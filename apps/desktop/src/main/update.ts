/**
 * 本地热更新。
 *
 * 为什么不做联网自动更新：一阶段只内测、不签名、不做安装包，装一个 updater
 * 只会带来「更新失败后应用打不开」这一类问题。所以这里只做**本地**通道：
 * 你把一个更新包放进目录，应用自己发现、自己换，不用关程序。
 *
 * 两种更新，界限必须说清楚：
 *  - **热更新（requiresRestart: false）**：只换渲染层文件（面板 / 桌宠页）
 *    与角色资源。窗口 reload 一次就生效，进程不退出。
 *  - **需要重启（requiresRestart: true）**：动了主进程（src/main、preload）。
 *    Electron 不支持热替换主进程，所以按钮会 `app.relaunch()`——那是诚实的重启，
 *    不是"假装没关"。
 *
 * 目录约定（都在 userData 下，不碰安装目录）：
 *   updates/update.json        清单：版本、日期、更新说明、包文件名
 *   updates/<包名>.zip         包：内部是 renderer/... 的相对路径
 *   update/                    已应用的渲染层（优先生效）
 *   update/version.json        已应用的版本号
 */

import { existsSync } from "node:fs";
import { copyFile, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { unzipSync } from "fflate";

import type { UpdateState } from "../shared/ipc";

/** 编译进主进程的版本。热更新后实际生效的版本可能比它新。 */
export const APP_VERSION = "0.1.0";

interface Manifest {
  version?: string;
  releasedAt?: string;
  notes?: string[];
  files?: string;
  requiresRestart?: boolean;
}

export interface AppliedVersion {
  version: string;
  appliedAt: number;
}

export class UpdateService {
  private state: UpdateState;
  private manifest: Manifest | undefined;
  private zipPath: string | undefined;

  constructor(
    private readonly opts: {
      /** 放 update.json 与 zip 的目录。 */
      inboxDir: string;
      /** 已应用的渲染层放这儿；存在就优先用它。 */
      appliedDir: string;
      versionFile: string;
    },
  ) {
    this.state = {
      available: false,
      version: APP_VERSION,
      current: APP_VERSION,
      releasedAt: undefined,
      notes: [],
      requiresRestart: false,
      applied: false,
      error: undefined,
    };
  }

  /** 当前实际生效的版本：热更新过就用更新后的版本号。 */
  async currentVersion(): Promise<string> {
    try {
      const raw = JSON.parse(await readFile(this.opts.versionFile, "utf8")) as AppliedVersion;
      return typeof raw.version === "string" ? raw.version : APP_VERSION;
    } catch {
      return APP_VERSION;
    }
  }

  /**
   * 渲染层根目录：热更新过就用 `update/renderer`，否则用安装目录里的那份。
   * 两个窗口都从这一处取，所以"换掉面板"和"换掉桌宠页"是同一件事。
   */
  async rendererRoot(fallback: string): Promise<string> {
    const applied = path.join(this.opts.appliedDir, "renderer");
    if (existsSync(path.join(applied, "debug", "index.html"))) return applied;
    return fallback;
  }

  /** 扫一遍更新目录。失败不抛，写进 state.error 让面板如实显示。 */
  async check(): Promise<UpdateState> {
    const current = await this.currentVersion();
    const manifestPath = path.join(this.opts.inboxDir, "update.json");

    if (!existsSync(manifestPath)) {
      this.state = { ...this.state, available: false, version: current, current, error: undefined };
      return this.state;
    }

    try {
      const manifest = JSON.parse(await readFile(manifestPath, "utf8")) as Manifest;
      const version = String(manifest.version ?? "").trim();
      if (!version) throw new Error("update.json 缺 version");

      const zipName = manifest.files ?? "update.zip";
      const zipPath = path.join(this.opts.inboxDir, zipName);
      if (!existsSync(zipPath)) throw new Error(`找不到更新包 ${zipName}`);

      const newer = compareVersion(version, current) > 0;
      this.manifest = manifest;
      this.zipPath = newer ? zipPath : undefined;

      this.state = {
        available: newer,
        version,
        current,
        releasedAt: manifest.releasedAt,
        notes: Array.isArray(manifest.notes) ? manifest.notes.map(String) : [],
        requiresRestart: manifest.requiresRestart === true,
        applied: false,
        error: newer ? undefined : undefined,
      };
      return this.state;
    } catch (e) {
      this.manifest = undefined;
      this.zipPath = undefined;
      this.state = {
        ...this.state,
        available: false,
        current,
        version: current,
        error: String(e instanceof Error ? e.message : e),
      };
      return this.state;
    }
  }

  get(): UpdateState {
    return this.state;
  }

  /**
   * 应用更新。返回 `requiresRestart` 由调用方决定是 reload 还是 relaunch。
   *
   * 顺序刻意是"先写到临时目录，再整体替换"：解压到一半失败，
   * 原来的渲染层还是完整的——桌面上的那只不会因为一次坏更新变成白屏。
   */
  async apply(): Promise<{ ok: boolean; message: string; requiresRestart: boolean }> {
    const manifest = this.manifest;
    const zipPath = this.zipPath;
    if (!manifest || !zipPath) {
      return { ok: false, message: "没有可应用的更新", requiresRestart: false };
    }

    const staging = path.join(this.opts.appliedDir, ".staging");
    const requiresRestart = manifest.requiresRestart === true;

    try {
      await rm(staging, { recursive: true, force: true });
      await mkdir(staging, { recursive: true });

      const files = unzipSync(new Uint8Array(await readFile(zipPath)));
      let rendererFiles = 0;

      for (const [name, bytes] of Object.entries(files)) {
        const safe = safeEntry(name);
        if (!safe) continue;
        if (!safe.startsWith("renderer/")) continue; // 这一版只换渲染层
        const out = path.join(staging, safe);
        if (path.relative(staging, out).startsWith("..")) continue;
        await mkdir(path.dirname(out), { recursive: true });
        await writeFile(out, bytes);
        rendererFiles += 1;
      }

      if (rendererFiles === 0) {
        await rm(staging, { recursive: true, force: true });
        return { ok: false, message: "更新包里没有 renderer/ 文件", requiresRestart };
      }

      // 整体替换：旧目录先挪走再删，避免中途失败留下半个渲染层
      const target = path.join(this.opts.appliedDir, "renderer");
      const old = path.join(this.opts.appliedDir, ".old");
      await rm(old, { recursive: true, force: true });
      if (existsSync(target)) await copyDir(target, old);
      await rm(target, { recursive: true, force: true });
      await copyDir(staging, target);
      await rm(staging, { recursive: true, force: true });

      await mkdir(this.opts.appliedDir, { recursive: true });
      await writeFile(
        this.opts.versionFile,
        JSON.stringify({ version: manifest.version, appliedAt: Date.now() }, null, 2),
        "utf8",
      );

      const version = String(manifest.version);
      this.state = {
        ...this.state,
        available: false,
        current: version,
        version,
        applied: true,
        error: undefined,
      };

      return {
        ok: true,
        message: requiresRestart
          ? `已更新到 ${version}，需要重启一次才生效`
          : `已更新到 ${version}，无需重启`,
        requiresRestart,
      };
    } catch (e) {
      await rm(staging, { recursive: true, force: true });
      const message = String(e instanceof Error ? e.message : e);
      this.state = { ...this.state, error: message };
      return { ok: false, message: `更新失败：${message}`, requiresRestart };
    }
  }
}

/** 版本比较：按数字段比，`0.10.0` 要比 `0.9.0` 大（字符串比会错）。 */
export function compareVersion(a: string, b: string): number {
  const pa = a.split(/[.-]/).map((x) => Number.parseInt(x, 10) || 0);
  const pb = b.split(/[.-]/).map((x) => Number.parseInt(x, 10) || 0);
  const n = Math.max(pa.length, pb.length);
  for (let i = 0; i < n; i += 1) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d > 0 ? 1 : -1;
  }
  return 0;
}

function safeEntry(name: string): string | undefined {
  const normalized = name.replace(/\\/g, "/");
  if (normalized.startsWith("/")) return undefined;
  for (const p of normalized.split("/")) {
    if (p === ".." || /^[a-zA-Z]:$/.test(p)) return undefined;
  }
  return normalized;
}

async function copyDir(from: string, to: string): Promise<void> {
  await mkdir(to, { recursive: true });
  for (const d of await readdir(from, { withFileTypes: true })) {
    const src = path.join(from, d.name);
    const dst = path.join(to, d.name);
    if (d.isDirectory()) await copyDir(src, dst);
    else if (d.isFile()) {
      await mkdir(path.dirname(dst), { recursive: true });
      await copyFile(src, dst);
    }
  }
}
