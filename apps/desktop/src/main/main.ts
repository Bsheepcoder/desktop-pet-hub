/**
 * 主进程入口。
 *
 * 这里只做四件事：注册协议 → 建窗 → 装配状态宿主 → 接 IPC。
 * 具体逻辑都在 pet-window.ts / state-host.ts / character-store.ts 里。
 */

import { app, BrowserWindow, ipcMain, Menu } from "electron";
import path from "node:path";

import { UNIFIED_STATES, type UnifiedState } from "@desktop-pet/core";

import { loadInstalled } from "./character-store";
import { DevPanel } from "./dev-panel";
import { PetWindow } from "./pet-window";
import {
  allowMediaRoot,
  defaultCharacterRoot,
  handleMediaProtocol,
  registerMediaScheme,
} from "./media-protocol";
import { StateHost } from "./state-host";

// 编译目标是 CommonJS，`__dirname` 直接可用
const here = __dirname;
const appRoot = path.join(here, "..", "..");
const preloadDir = path.join(here, "..", "preload");

const charactersRoot = defaultCharacterRoot();
allowMediaRoot(charactersRoot);

// 必须在 ready 之前
registerMediaScheme();

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.exit(0);
} else {
  boot();
}

function boot(): void {
  let pet: PetWindow | undefined;
  let panel: DevPanel | undefined;

  const host = new StateHost(
    (state, group, actionFile) => {
      pet?.send({ type: "set-state", state, group, actionFile });
      panel?.pushStatus();
    },
    {
      onStatus: () => panel?.pushStatus(),
      onCharacter: (character) => pet?.send({ type: "set-character", character }),
    },
    // 面板驱动时关掉心跳衰减：否则演示中途会自动跳回 idle
    { disableDecay: true },
  );

  app.on("second-instance", () => {
    panel?.open();
  });

  // macOS：Finder 双击角色包在这里进（可能早于 app.ready）
  const pendingOpen: string[] = [];
  app.on("open-file", (event, filePath) => {
    event.preventDefault();
    if (app.isReady() && panel) {
      void panel.importFromPath(filePath);
    } else {
      pendingOpen.push(filePath);
    }
  });

  app.whenReady().then(async () => {
    handleMediaProtocol();
    installAppMenu();

    pet = new PetWindow(path.join(preloadDir, "pet.js"));
    panel = new DevPanel({
      preloadPath: path.join(preloadDir, "debug.js"),
      htmlPath: path.join(appRoot, "src", "renderer", "debug", "index.html"),
      charactersRoot,
      host,
      onCharacterImported: () => pet?.send({ type: "set-playback", playing: true }),
    });

    const installed = await loadInstalled(charactersRoot);
    if (installed) host.setCharacter(installed);

    await pet.load(path.join(appRoot, "src", "renderer", "pet", "index.html"));
    host.start();

    // 没有角色就先开面板引导导入
    if (!installed) panel.open();

    // 命令行指定的包（win/linux）与 Finder 双击（mac）走同一条导入路径
    const fromArgv = process.argv.find((a) => /\.(zip|petpkg)$/i.test(a));
    for (const p of [...(fromArgv ? [fromArgv] : []), ...pendingOpen]) {
      const r = await panel.importFromPath(p);
      // 失败必须留痕：否则用户双击一个坏包，看到的是"什么都没发生"
      if (!r.ok) console.error(`[pack] ${p} → ${r.message}`);
      else console.log(`[pack] ${r.message}`);
    }
    pendingOpen.length = 0;

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) panel?.open();
    });

    // ── 冒烟模式：只用于 CI/本地验证，正常启动不会进这里 ──
    if (process.env.PET_SMOKE_OUT) {
      await runSmoke(host, pet, panel);
    }
  });

  // ── IPC：状态入口（面板 + 将来的适配器共用） ──────────────
  ipcMain.handle("state:apply", (_e, state: unknown) => {
    host.apply(state, "panel");
    return host.status();
  });

  ipcMain.handle("debug:flood", (_e, count: unknown) => {
    const n = typeof count === "number" ? Math.max(1, Math.min(200, count)) : 30;
    host.flood(n, UNIFIED_STATES as readonly UnifiedState[]);
    return host.status();
  });

  ipcMain.handle("debug:status", () => host.status());

  ipcMain.handle("debug:import", async () => panel?.pickAndImport() ?? { ok: false, message: "面板未就绪" });

  // ── IPC：桌宠页回执 ──────────────────────────────────
  ipcMain.on("pet:content-size", (_e, size: { width: number; height: number }) => {
    pet?.setContentSize(size);
  });

  ipcMain.on("pet:video-hitbox", (_e, hitbox: { x: number; y: number; width: number; height: number } | undefined) => {
    pet?.setVideoHitbox(hitbox);
  });

  ipcMain.on("pet:drag-begin", () => pet?.beginDrag());
  ipcMain.on("pet:drag-move", () => pet?.dragMove());
  ipcMain.on("pet:drag-end", () => pet?.endDrag());

  ipcMain.on("pet:open-menu", () => {
    if (!pet) return;
    pet.popupMenu([
      { label: "导入角色包…", click: () => void panel?.pickAndImport() },
      { label: "调试面板…", click: () => panel?.open() },
      { type: "separator" },
      { label: "退出", role: "quit" },
    ]);
  });

  ipcMain.on("pet:open-debug", () => panel?.open());

  ipcMain.handle("pet:character", () => host.getCharacter());

  app.on("window-all-closed", () => {
    host.stop();
    if (process.platform !== "darwin") app.quit();
  });
}

/**
 * macOS 必须有应用菜单：Cmd+Q / Cmd+C / Cmd+V 由菜单 role 提供，
 * 没有菜单这些快捷键全部失效。Windows 上 frameless 窗口看不见菜单，置空无妨。
 */
function installAppMenu(): void {
  if (process.platform !== "darwin") {
    Menu.setApplicationMenu(null);
    return;
  }
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { role: "appMenu" },
      { role: "editMenu" },
      { role: "windowMenu" },
    ]),
  );
}

/**
 * 冒烟：把 8 个状态逐个灌进去，每个状态截一张 PNG。
 *
 * 这是唯一能证明"真的解出了 alpha 画面"的手段——单测只能证明串到了哪一步。
 */
async function runSmoke(
  host: StateHost,
  pet: PetWindow,
  panel: DevPanel | undefined,
): Promise<void> {
  const outDir = process.env.PET_SMOKE_OUT as string;
  const { mkdir, writeFile } = await import("node:fs/promises");

  await mkdir(outDir, { recursive: true });
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  const results: { state: string; group?: string; action?: string; bytes: number }[] = [];

  for (const state of UNIFIED_STATES) {
    host.apply(state, "smoke");
    await wait(900); // 让状态机驻留 + 首帧解码完成

    const status = host.status();
    const shot = await pet.win.webContents.capturePage();
    const png = shot.toPNG();
    await writeFile(`${outDir}/${state}.png`, png);
    results.push({
      state,
      group: status.group,
      action: status.actionFile ?? undefined,
      bytes: png.byteLength,
    });
  }

  await writeFile(`${outDir}/report.json`, JSON.stringify(results, null, 2), "utf8");
  console.log("[smoke] " + JSON.stringify(results));
  panel?.pushStatus();

  await wait(300);
  app.exit(0);
}
