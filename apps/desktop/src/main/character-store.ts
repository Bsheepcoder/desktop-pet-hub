/**
 * 角色包加载：`character-forge/1`（zip）。
 *
 * 设计要点：
 *  - **导入是复制，不是引用**。包解开到 userData/characters/<id>/，之后即使原 zip 被删也能用。
 *  - **不信任包内容**。条目名可能带 `../`、可能是绝对路径、可能是 NFD 与实际字节不符——全部拦。
 *  - **动作组是数据**。这里只负责把 `group_name` 原样带出来，不做语义判断（那是 core 的事）。
 */

import { unzipSync } from "fflate";
import { mkdir, readFile, rm, writeFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";

import { mediaUrl } from "./media-url";
import type { ActionView, CharacterView } from "../shared/ipc";

export const PACK_FORMAT = "character-forge/1";
export const MANIFEST = "character.json";

interface ManifestAction {
  name?: string;
  group_name?: string;
  loop?: boolean;
  file?: string;
}

interface Manifest {
  format?: string;
  version?: number;
  name?: string;
  description?: string;
  actions?: ManifestAction[];
}

export class PackError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PackError";
  }
}

export interface ImportedCharacter {
  view: CharacterView;
  /** 动作名 → 磁盘绝对路径，供状态机选源。 */
  files: Map<string, string>;
}

function safeEntry(name: string): string | undefined {
  // 统一分隔符，拒绝绝对路径与上跳
  const normalized = name.replace(/\\/g, "/");
  if (normalized.startsWith("/")) return undefined;
  const parts = normalized.split("/");
  for (const p of parts) {
    if (p === "" || p === ".") continue;
    if (p === "..") return undefined;
    if (/^[a-zA-Z]:$/.test(p)) return undefined;
  }
  return normalized;
}

function newId(): string {
  return `char_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}

/**
 * 从 zip 字节导入。返回已落盘的角色视图。
 */
export async function importPack(
  zipBytes: Uint8Array,
  charactersRoot: string,
): Promise<ImportedCharacter> {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(zipBytes);
  } catch {
    throw new PackError("不是有效的 zip 文件");
  }

  // 索引键同时做两件事：NFC 归一化 + 反斜杠转正斜杠。
  // 为什么既要：mac 归档工具可能写 NFD，Windows 的 .NET/资源管理器打 zip 会写
  // `actions\a.webm` 这种反斜杠条目，而清单里几乎总是写正斜杠。
  const key = (name: string): string => name.replace(/\\/g, "/").normalize("NFC");
  const byNormalized = new Map<string, string>();
  for (const name of Object.keys(files)) {
    byNormalized.set(key(name), name);
  }
  const resolveEntry = (want: string): string | undefined => {
    const direct = files[want] ? want : undefined;
    if (direct) return direct;
    return byNormalized.get(key(want));
  };

  const manifestName = resolveEntry(MANIFEST);
  if (!manifestName) throw new PackError(`不是角色包：缺 ${MANIFEST}`);

  let manifest: Manifest;
  try {
    manifest = JSON.parse(new TextDecoder().decode(files[manifestName]!)) as Manifest;
  } catch {
    throw new PackError(`${MANIFEST} 不是合法 JSON`);
  }

  if (!String(manifest.format ?? "").startsWith("character-forge/")) {
    throw new PackError(`不认识的角色包格式 ${JSON.stringify(manifest.format)}`);
  }

  const id = newId();
  const dest = path.join(charactersRoot, id);
  await mkdir(dest, { recursive: true });

  const actions: ActionView[] = [];
  const actionFiles = new Map<string, string>();

  for (const spec of manifest.actions ?? []) {
    const entryWanted = spec.file;
    if (!entryWanted) continue;

    const safe = safeEntry(entryWanted);
    if (!safe) continue;

    const entry = resolveEntry(safe);
    if (!entry) continue;

    const data = files[entry];
    if (!data) continue;

    // 落盘名必须取自**条目真名**，而不是清单里写的名字：
    // 两者可能在 NFD/NFC 上不一致（mac 上很常见），用清单名会导致「写完读不到」。
    const fileName = path.basename(entry.replace(/\\/g, "/"));
    const out = path.join(dest, fileName);
    // 再挡一次：basename 后仍要确认落在 dest 内
    if (path.relative(dest, out).startsWith("..")) continue;

    await writeFile(out, data);

    const name = spec.name ?? path.basename(fileName, path.extname(fileName));
    const group = spec.group_name ?? "idle";
    const view: ActionView = {
      name,
      group,
      url: mediaUrl(out),
      loop: spec.loop !== false,
    };
    actions.push(view);
    actionFiles.set(`${group}\u0000${name}`, out);
  }

  // 母图（可选，用于设置页缩略图）
  const masterKey = Object.keys(files).find((n) => n.toLowerCase().startsWith("master."));
  if (masterKey) {
    const ext = path.extname(masterKey) || ".png";
    await writeFile(path.join(dest, `master${ext}`), files[masterKey]!);
  }

  if (actions.length === 0) {
    await rm(dest, { recursive: true, force: true });
    throw new PackError("角色包里没有任何可用动作");
  }

  const groups = [...new Set(actions.map((a) => a.group))].sort();

  const view: CharacterView = {
    id,
    name: manifest.name?.trim() || "未命名角色",
    description: manifest.description ?? "",
    actions,
    groups,
  };

  await writeFile(
    path.join(dest, "index.json"),
    JSON.stringify({ view, actionFiles: Object.fromEntries(actionFiles) }, null, 2),
    "utf8",
  );

  return { view, files: actionFiles };
}

/** 启动时找回上次导入的角色（只恢复第一个，MVP 一只宠物）。 */
export async function loadInstalled(
  charactersRoot: string,
): Promise<ImportedCharacter | undefined> {
  if (!existsSync(charactersRoot)) return undefined;
  const entries = await readdir(charactersRoot, { withFileTypes: true });
  const dirs = entries.filter((e) => e.isDirectory()).map((e) => e.name).sort();

  for (const dir of dirs) {
    const indexPath = path.join(charactersRoot, dir, "index.json");
    if (!existsSync(indexPath)) continue;
    try {
      const raw = JSON.parse(await readFile(indexPath, "utf8")) as {
        view: CharacterView;
        actionFiles: Record<string, string>;
      };
      // 重新生成 url：userData 路径可能在两台机器上不同
      const actions = raw.view.actions.map((a) => ({
        ...a,
        url: mediaUrl(raw.actionFiles[`${a.group}\u0000${a.name}`] ?? ""),
      }));
      return {
        view: { ...raw.view, actions },
        files: new Map(Object.entries(raw.actionFiles)),
      };
    } catch {
      continue;
    }
  }
  return undefined;
}
