/**
 * 主进程入口。
 *
 * 这里只做四件事：注册协议 → 建窗 → 装配状态宿主 → 接 IPC。
 * 具体逻辑都在 pet-window.ts / state-host.ts / character-store.ts 里。
 */

import { app, BrowserWindow, ipcMain, Menu } from "electron";
import path from "node:path";

import { UNIFIED_STATES, type UnifiedState } from "@desktop-pet/core";

import {
  listBuiltin,
  listInstalled,
  loadBuiltinCharacter,
  loadInstalled,
  loadInstalledAt,
  portraitUrl,
  type ImportedCharacter,
} from "./character-store";
import { DevPanel } from "./dev-panel";
import { PetWindow } from "./pet-window";
import { SettingsStore, isThemePref } from "./settings";
import {
  allowMediaRoot,
  defaultCharacterRoot,
  handleMediaProtocol,
  registerMediaScheme,
} from "./media-protocol";
import { StateHost } from "./state-host";
import { APP_VERSION, UpdateService } from "./update";
import type { CharacterSummary, DebugStatus, PanelView } from "../shared/ipc";

// 编译目标是 CommonJS，`__dirname` 直接可用
const here = __dirname;
const appRoot = path.join(here, "..", "..");
const preloadDir = path.join(here, "..", "preload");

const charactersRoot = defaultCharacterRoot();
allowMediaRoot(charactersRoot);

/**
 * 随包发布的角色（`resources/characters/<名字>/`）。
 *
 * 打包后走 extraResources，落在 `process.resourcesPath/characters`，是普通文件，
 * 不进 asar——这样 pet-media:// 的 stat + createReadStream 与开发态行为一致。
 */
const builtinRoot = app.isPackaged
  ? path.join(process.resourcesPath, "characters")
  : path.join(appRoot, "resources", "characters");
allowMediaRoot(builtinRoot);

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

  // 设置要先读出来：启动位置、比例都靠它
  const settings = new SettingsStore(path.join(app.getPath("userData"), "settings.json"));

  // 本地热更新：update.json + zip 放在 userData/updates/ 里
  const userData = app.getPath("userData");
  const updates = new UpdateService({
    inboxDir: path.join(userData, "updates"),
    appliedDir: path.join(userData, "update"),
    versionFile: path.join(userData, "update", "version.json"),
  });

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
    {
      disableDecay: true,
      settings: () => settings.all(),
      // 未打包时 setLoginItemSettings 写不进开机项，面板不能假装成功
      autostartEffective: app.isPackaged,
      update: () => updates.get(),
    },
  );

  app.on("second-instance", () => {
    panel?.open("panel");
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

  /**
   * 已装的所有角色：内置的 + 用户导入的，并标出当前在用哪只。
   * 顺序是"内置在前"——它是产品的默认选项，不是意外。
   */
  const listCharacters = async (): Promise<CharacterSummary[]> => {
    const active = host.getCharacter();
    const out: CharacterSummary[] = [];

    for (const b of await listBuiltin(builtinRoot)) {
      const dir = b.id.slice("builtin_".length);
      out.push({
        id: b.id,
        name: b.name,
        groups: b.groups,
        actions: b.actions,
        builtin: true,
        active: active?.id === b.id,
        portrait: portraitUrl(path.join(builtinRoot, dir)),
      });
    }

    for (const i of await listInstalled(charactersRoot)) {
      out.push({
        id: i.id,
        name: i.name,
        groups: i.groups,
        actions: i.actions,
        builtin: false,
        active: active?.id === i.id,
        portrait: portraitUrl(path.join(charactersRoot, i.id)),
      });
    }

    return out;
  };

  /** 按 id 加载一个角色（内置或已导入）。 */
  const loadById = async (id: string): Promise<ImportedCharacter | undefined> => {
    if (id.startsWith("builtin_")) {
      const hit = (await listBuiltin(builtinRoot)).find((b) => b.id === id);
      return hit ? hit.load() : undefined;
    }
    return loadInstalledAt(charactersRoot, id);
  };

  /** IPC 回来的一律是这一份：宿主的裁决 + 面板的视图与角色清单。 */
  const status = async (): Promise<DebugStatus> =>
    panel
      ? panel.build()
      : { ...host.status(), view: "panel" as PanelView, characters: await listCharacters() };

  app.whenReady().then(async () => {
    handleMediaProtocol();
    installAppMenu();

    await settings.load();
    await updates.check();

    pet = new PetWindow(path.join(preloadDir, "pet.js"));

    // 渲染层根：热更新过就用 userData 里那份，否则用安装目录
    const rendererRoot = await updates.rendererRoot(path.join(appRoot, "src", "renderer"));

    panel = new DevPanel({
      preloadPath: path.join(preloadDir, "debug.js"),
      htmlPath: path.join(rendererRoot, "debug", "index.html"),
      charactersRoot,
      host,
      onCharacterImported: () => pet?.send({ type: "set-playback", playing: true }),
      listCharacters,
    });

    // 默认角色：上次在用的 > 用户导入的 > 内置的那一只。
    // 这条顺序就是"内置 = 默认选项"的可执行定义。
    const wanted = settings.all().characterId;
    let current = wanted ? await loadById(wanted) : undefined;
    if (!current) {
      current = (await loadInstalled(charactersRoot)) ?? (await loadBuiltinCharacter(builtinRoot));
    }
    if (current) host.setCharacter(current);

    await pet.load(path.join(rendererRoot, "pet", "index.html"));

    // 比例与位置先灌进去，再让首帧上屏，避免"先在左上角闪一下再跳到右下"
    pet.send({ type: "set-scale", maxEdge: settings.edge() });
    const saved = settings.all().position;
    if (saved) pet.moveTo(saved);

    host.start();

    // 真的没有角色才开面板引导导入（内置角色在，就不弹）
    if (!current) panel.open("panel");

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
      if (BrowserWindow.getAllWindows().length === 0) panel?.open("panel");
    });

    // ── 冒烟模式：只用于 CI/本地验证，正常启动不会进这里 ──
    if (process.env.PET_SMOKE_OUT) {
      await runSmoke(host, pet, panel);
    }
  });

  // ── IPC：状态入口（面板 + 将来的适配器共用） ──────────────
  ipcMain.handle("state:apply", async (_e, state: unknown) => {
    host.apply(state, "panel");
    return status();
  });

  ipcMain.handle("debug:flood", async (_e, count: unknown) => {
    const n = typeof count === "number" ? Math.max(1, Math.min(200, count)) : 30;
    host.flood(n, UNIFIED_STATES as readonly UnifiedState[]);
    return status();
  });

  ipcMain.handle("debug:status", () => status());

  ipcMain.handle("debug:import", async () => panel?.pickAndImport() ?? { ok: false, message: "面板未就绪" });

  // ── IPC：面板视图与设置 ──────────────────────────────
  ipcMain.handle("panel:view", async (_e, view: unknown) => {
    if (isPanelView(view)) panel?.setView(view);
    return status();
  });

  ipcMain.handle("settings:theme", async (_e, theme: unknown) => {
    if (isThemePref(theme)) settings.setTheme(theme);
    await panel?.pushStatus();
    return status();
  });

  ipcMain.handle("settings:scale", async (_e, pos: unknown) => {
    if (typeof pos === "number" && Number.isFinite(pos)) {
      settings.setScale(pos);
      pet?.send({ type: "set-scale", maxEdge: settings.edge() });
    }
    await panel?.pushStatus();
    return status();
  });

  ipcMain.handle("settings:autostart", async (_e, on: unknown) => {
    if (typeof on === "boolean") {
      settings.setAutostart(on);
      // 开发态没有真正的 exe，写了也是错的，干脆不写
      if (app.isPackaged) {
        app.setLoginItemSettings({ openAtLogin: on, openAsHidden: true });
      }
    }
    await panel?.pushStatus();
    return status();
  });

  ipcMain.handle("characters:use", async (_e, id: unknown) => {
    if (typeof id === "string") {
      const loaded = await loadById(id);
      if (loaded) {
        host.setCharacter(loaded);
        settings.setCharacterId(loaded.view.id);
        pet?.send({ type: "set-playback", playing: true });
      } else {
        console.error(`[pack] 切换角色失败：${id}`);
      }
    }
    await panel?.pushStatus();
    return status();
  });

  ipcMain.handle("app:version", () => ({ app: APP_VERSION, effective: updates.get().current }));

  ipcMain.handle("update:check", async () => {
    await updates.check();
    await panel?.pushStatus();
    return status();
  });

  /**
   * 应用更新。这是"不关程序"的实现点：
   *  - 只换渲染层 → 两个窗口 loadFile 一次，进程不动；
   *  - 动了主进程 → app.relaunch()，如实重启。
   */
  ipcMain.handle("update:apply", async () => {
    const r = await updates.apply();
    if (!r.ok) {
      await panel?.pushStatus();
      return { ok: false, message: r.message, restarted: false };
    }

    if (r.requiresRestart) {
      await settings.flush();
      app.relaunch();
      app.exit(0);
      return { ok: true, message: r.message, restarted: true };
    }

    // 热路径：重新解析渲染层根，把两个窗口都刷一遍，再通知面板
    const root = await updates.rendererRoot(path.join(appRoot, "src", "renderer"));
    panel?.reload(path.join(root, "debug", "index.html"));
    if (pet) {
      await pet.load(path.join(root, "pet", "index.html"));
      pet.send({ type: "set-scale", maxEdge: settings.edge() });
      const savedPos = settings.all().position;
      if (savedPos) pet.moveTo(savedPos);
      const again = host.getView();
      if (again) pet.send({ type: "set-character", character: again });
    }
    await panel?.pushStatus();
    return { ok: true, message: r.message, restarted: false };
  });

  ipcMain.on("panel:close", () => panel?.close());

  ipcMain.on("app:quit", () => {
    void settings.flush().finally(() => app.quit());
  });

  // ── IPC：桌宠页回执 ──────────────────────────────────
  ipcMain.on("pet:content-size", (_e, size: { width: number; height: number }) => {
    pet?.setContentSize(size);
  });

  ipcMain.on("pet:video-hitbox", (_e, hitbox: { x: number; y: number; width: number; height: number } | undefined) => {
    pet?.setVideoHitbox(hitbox);
  });

  ipcMain.on("pet:drag-begin", () => pet?.beginDrag());
  ipcMain.on("pet:drag-move", () => pet?.dragMove());
  ipcMain.on("pet:drag-end", () => {
    pet?.endDrag();
    // 位置不是设置项，是它自己的记性：松手就记，不清空
    const b = pet?.win.getBounds();
    if (b) settings.setPosition({ x: b.x, y: b.y });
  });

  ipcMain.on("pet:open-menu", () => {
    if (!pet) return;
    pet.popupMenu([
      { label: "打开面板…", click: () => panel?.open("panel") },
      { label: "角色库…", click: () => panel?.open("library") },
      { label: "导入角色包…", click: () => void panel?.pickAndImport() },
      { label: "设置…", click: () => panel?.open("settings") },
      { label: "调试视图…", click: () => panel?.open("debug") },
      { type: "separator" },
      { label: "退出", role: "quit" },
    ]);
  });

  ipcMain.on("pet:open-debug", () => panel?.open("debug"));

  ipcMain.handle("pet:character", () => host.getView());

  app.on("window-all-closed", () => {
    host.stop();
    void settings.flush();
    if (process.platform !== "darwin") app.quit();
  });
}

/** 面板视图的白名单。`unknown` 从 IPC 过来，不能直接信。 */
function isPanelView(v: unknown): v is PanelView {
  return v === "panel" || v === "library" || v === "plugins" || v === "settings" || v === "debug";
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
