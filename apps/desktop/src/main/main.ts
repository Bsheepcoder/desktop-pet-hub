/**
 * 主进程入口。
 *
 * 这里只做四件事：注册协议 → 建窗 → 装配状态宿主 → 接 IPC。
 * 具体逻辑都在 pet-window.ts / state-host.ts / character-store.ts 里。
 */

import { app, BrowserWindow, ipcMain, Menu, shell } from "electron";
import { existsSync, mkdirSync } from "node:fs";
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
import type { ApplyResult, CharacterSummary, DebugStatus, PanelView } from "../shared/ipc";

/**
 * 测试/冒烟用的数据目录覆盖。必须在任何 `app.getPath("userData")` 之前设置——
 * 模块顶层的 `defaultCharacterRoot()` 就是第一个调用点。
 */
if (process.env.PET_USER_DATA) {
  const dir = path.resolve(process.env.PET_USER_DATA);
  mkdirSync(dir, { recursive: true });
  app.setPath("userData", dir);
}

// 编译目标是 CommonJS，`__dirname` 直接可用
const here = __dirname;
const appRoot = path.join(here, "..", "..");
const preloadDir = path.join(here, "..", "preload");
/** dist 根：开发态允许更新包覆盖主进程产物。 */
const distRoot = path.join(here, "..");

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
    packaged: app.isPackaged,
    charactersRoot,
    devDistRoot: distRoot,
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
      // 应用已经在跑：导入完要当面回话，不然用户以为双击没反应
      void panel.importFromPath(filePath).then((r) => {
        if (!r.ok) panel?.open("library");
        panel?.toast(r.message, r.ok ? "ok" : "error");
      });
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
        sceneCount: b.sceneCount,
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
        sceneCount: i.sceneCount,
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

  /**
   * 桌宠页重新加载之后，这三样必须重新灌一遍。
   * 成功路径与回滚路径共用它——分开写一定会有一边漏参数。
   */
  const reapplyPetState = (p: PetWindow): void => {
    p.send({ type: "set-scale", maxEdge: settings.edge() });
    const saved = settings.all().position;
    if (saved) p.moveTo(saved);
    const view = host.getView();
    if (view) p.send({ type: "set-character", character: view });
  };

  /** 载入一份渲染层到两个窗口，并等哨兵报告“页面真的跑起来了”。 */
  const loadRenderer = async (root: string): Promise<boolean> => {
    await panel?.reload(path.join(root, "debug", "index.html"));

    const panelOk = panel ? await panel.waitBooted("window.__PANEL_BOOTED__ === true") : true;
    if (!panelOk) return false;

    if (pet) {
      await pet.load(path.join(root, "pet", "index.html"));
      const petOk = await pet.waitBooted("window.__PET_BOOTED__ === true");
      if (!petOk) return false;
      reapplyPetState(pet);
    }
    return true;
  };

  /**
   * 应用更新。这是“不关程序”的实现点：
   *  - 只换渲染层 → 两个窗口 loadFile 一次，进程不动；
   *  - 动了主进程 → 打包态只能换安装包，开发态 relaunch；
   *  - 新渲染层没通过启动检查 → 回滚，并如实报失败。
   */
  const applyUpdateFlow = async (): Promise<ApplyResult> => {
    const r = await updates.apply();
    if (!r.ok) {
      await panel?.pushStatus();
      return r;
    }

    if (r.phase === "needs-restart") {
      await settings.flush();
      app.relaunch();
      app.exit(0);
      return { ...r, restarted: true, message: `${r.message}，正在重启` };
    }

    const root = await updates.rendererRoot(path.join(appRoot, "src", "renderer"));
    const healthy = await loadRenderer(root);

    if (!healthy) {
      const back = await updates.rollback("新渲染层未通过启动检查");
      await loadRenderer(back ?? path.join(appRoot, "src", "renderer"));
      panel?.invalidateCharacters();
      await panel?.pushStatus();
      return { ok: false, phase: "error", message: "更新未通过启动检查，已回滚", restarted: false };
    }

    // 角色可能被换过，清单缓存必须作废
    panel?.invalidateCharacters();
    await panel?.pushStatus();
    return { ...r, restarted: false };
  };

  app.whenReady().then(async () => {
    handleMediaProtocol();
    installAppMenu();

    await settings.load();
    await updates.init();
    await updates.check();

    pet = new PetWindow(path.join(preloadDir, "pet.js"));

    // 渲染层根：热更新过就用 userData 里那份，否则用安装目录
    const rendererRoot = await updates.rendererRoot(path.join(appRoot, "src", "renderer"));

    panel = new DevPanel({
      preloadPath: path.join(preloadDir, "debug.js"),
      htmlPath: path.join(rendererRoot, "debug", "index.html"),
      charactersRoot,
      host,
      /**
       * 导入成功后做两件事：
       *  1. 把"当前在用哪只"写进设置——否则重启后按目录名排序兜底，
       *     可能回到上一次导入的那只，用户会以为"我的角色被换了"；
       *  2. 让桌宠页恢复播放（导入前可能处于暂停）。
       */
      onCharacterImported: () => {
        const id = host.getView()?.id;
        if (id) settings.setCharacterId(id);
        pet?.send({ type: "set-playback", playing: true });
      },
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
    console.log(`[pack] 当前角色：${current ? `${current.view.name}（${current.view.id}）` : "无"}`);

    await pet.load(path.join(rendererRoot, "pet", "index.html"));

    // 比例与位置先灌进去，再让首帧上屏，避免"先在左上角闪一下再跳到右下"
    pet.send({ type: "set-scale", maxEdge: settings.edge() });
    const saved = settings.all().position;
    if (saved) pet.moveTo(saved);

    // 投递箱里有新东西就推面板：放进去自己出现，用户不用点刷新
    const stopWatch = updates.watch(() => {
      panel?.invalidateCharacters();
      void panel?.pushStatus();
    });
    app.on("will-quit", stopWatch);

    host.start();

    // 真的没有角色才开面板引导导入（内置角色在，就不弹）
    if (!current) panel.open("panel");

    // 命令行指定的包（win/linux）与 Finder 双击（mac）走同一条导入路径
    const fromArgv = process.argv.find((a) => /\.(zip|petpkg)$/i.test(a));
    for (const p of [...(fromArgv ? [fromArgv] : []), ...pendingOpen]) {
      const r = await panel.importFromPath(p);
      // 失败必须留痕：否则用户双击一个坏包，看到的是"什么都没发生"
      console.error(`[pack] ${p} → ${r.message}`);
      if (!r.ok) panel.open("library");
      panel.toast(r.message, r.ok ? "ok" : "error");
    }
    pendingOpen.length = 0;

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) panel?.open("panel");
    });

    // ── 冒烟模式：只用于 CI/本地验证，正常启动不会进这里 ──
    if (process.env.PET_SMOKE_OUT) {
      await runSmoke(host, pet, panel);
    }

    // ── UI 审计：逐视图测量尺寸/溢出/对比度，产出 report.json + 截图 ──
    if (process.env.PET_UI_AUDIT) {
      await runUiAudit({ outDir: process.env.PET_UI_AUDIT, panel }).catch((e) => {
        console.error(`[ui-audit] 失败：${String(e)}`);
        app.exit(3);
      });
    }

    // ── 更新冒烟：真窗口 + 真包，证明热更与回滚都能用 ──
    if (process.env.PET_UPDATE_SMOKE) {
      await runUpdateSmoke({
        outDir: process.env.PET_UPDATE_SMOKE,
        updates,
        panel,
        apply: applyUpdateFlow,
      });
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
        panel?.toast(`「${id}」加载失败，还在用上一只`, "error");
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
  ipcMain.handle("update:apply", () => applyUpdateFlow());

  ipcMain.on("update:open-folder", () => {
    void shell.openPath(updates.get().inboxDir);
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
  return (
    v === "panel" ||
    v === "library" ||
    v === "plugins" ||
    v === "scenes" ||
    v === "settings" ||
    v === "debug"
  );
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
 * UI 审计：把六个视图逐个打开，注入 scripts/ui-probe.js 测量，并存一张截图。
 *
 * 为什么不是"看一眼"：尺寸、溢出、字号、点击目标、对比度都能算出来。
 * 算出来的东西可以复测，肉眼不能。
 */
async function runUiAudit(opts: { outDir: string; panel: DevPanel | undefined }): Promise<void> {
  const { mkdir, readFile, writeFile } = await import("node:fs/promises");
  await mkdir(opts.outDir, { recursive: true });
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  const panel = opts.panel;
  if (!panel) {
    await writeFile(path.join(opts.outDir, "report.json"), JSON.stringify({ error: "面板未就绪" }, null, 2), "utf8");
    app.exit(1);
    return;
  }

  // 审计探针不在安装包里（scripts/ 不进 asar）：打包态跑到这里说明是误用，
  // 直接说清楚并退出，不要留下一个"进程活着但什么都不做"的悬挂窗口。
  if (app.isPackaged || !existsSync(path.join(appRoot, "scripts", "ui-probe.js"))) {
    await writeFile(
      path.join(opts.outDir, "report.json"),
      JSON.stringify({ error: "UI 审计只能在开发态运行（需要 scripts/ui-probe.js）" }, null, 2),
      "utf8",
    );
    console.error("[ui-audit] 打包态不支持 UI 审计，请用 npm run audit:ui");
    app.exit(2);
    return;
  }

  const probe = await readFile(path.join(appRoot, "scripts", "ui-probe.js"), "utf8");
  const views: PanelView[] = ["panel", "library", "plugins", "scenes", "settings", "debug"];
  const report: Record<string, unknown>[] = [];

  panel.open("panel");
  await wait(1000);

  // 开机导入留下的回执（双击坏包要靠它解释），在视图切换之前取样
  const toastAtStart = await panel.evaluate(`(() => {
    const el = document.getElementById("toast");
    if (!el) return null;
    return { hidden: el.hidden, kind: el.dataset.kind || "", text: el.textContent || "" };
  })()`);

  for (const view of views) {
    panel.setView(view);
    await wait(650);
    const data = await panel.evaluate(`(() => {
${probe}
})()`);
    const png = await panel.capturePng();
    if (png) await writeFile(path.join(opts.outDir, `${view}.png`), png);
    report.push({ view, data });
  }

  // 操作回执：出现要可见、要在窗口内、几秒后要自己消失
  const toastCheck = await panel.evaluate(`(async () => {
    const el = document.getElementById("toast");
    if (!el) return { error: "页面里没有 #toast" };
    if (typeof window.__toast !== "function") return { error: "没有 __toast 钩子" };
    window.__toast("这是一条测试回执：导入角色包会在这里回话", "ok");
    await new Promise((r) => setTimeout(r, 320));
    const b = el.getBoundingClientRect();
    const shown = {
      hidden: el.hidden,
      on: el.dataset.on,
      w: Math.round(b.width),
      h: Math.round(b.height),
      right: Math.round(b.right),
      bottom: Math.round(b.bottom),
      text: el.textContent || "",
      font: getComputedStyle(el).fontSize,
    };
    const shiftsLayout = document.documentElement.scrollHeight > innerHeight + 1;
    await new Promise((r) => setTimeout(r, 4200));
    return { shown, shiftsLayout, after: { hidden: el.hidden, on: el.dataset.on } };
  })()`);

  const payload = { views: report, toastAtStart, toast: toastCheck };
  await writeFile(path.join(opts.outDir, "report.json"), JSON.stringify(payload, null, 2), "utf8");
  console.log(`[ui-audit] ${report.length} 个视图 → ${opts.outDir}`);
  await wait(150);
  app.exit(0);
}

/**
 * 更新冒烟：检查 → 应用 → 健康检查 / 回滚，然后把结果写成报告。
 *
 * 为什么必须跑真窗口：回滚能不能兜住坏渲染层，只有"真的把页面加载进去
 * 并等哨兵"才能回答。单测只能证明文件换对了。
 */
async function runUpdateSmoke(opts: {
  outDir: string;
  updates: UpdateService;
  panel: DevPanel | undefined;
  apply: () => Promise<ApplyResult>;
}): Promise<void> {
  const { mkdir, writeFile } = await import("node:fs/promises");
  await mkdir(opts.outDir, { recursive: true });

  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  // 面板要真开着，截图上才能看到横幅
  opts.panel?.open("panel");
  await wait(900);

  const checked = await opts.updates.check();
  // 应用前先量一次提示点：有更新必须看得见，否则"有更新就提示"无从验证
  const beforeApply = await opts.panel?.evaluate(
    `(() => {
      const a = document.getElementById("s-update-action");
      return {
        action: a ? (a.textContent || "").trim() : "",
        dot: !document.getElementById("s-update-dot")?.hidden,
      };
    })()`,
  );
  const result = await opts.apply();
  await wait(600);

  const png = await opts.panel?.capturePng();
  if (png) await writeFile(`${opts.outDir}/panel.png`, png);

  // 设置页的"软件更新"行：必须确认它没有把卡片顶出去、页脚还在
  opts.panel?.setView("settings");
  await wait(500);
  const settingsPng = await opts.panel?.capturePng();
  if (settingsPng) await writeFile(`${opts.outDir}/settings.png`, settingsPng);

  // OCR 认不出小字，所以直接问 DOM：那一行到底有没有被排版进来、有没有被裁掉
  const probe = await opts.panel?.evaluate(
    `(() => {
      const d = document.getElementById("s-update-dir");
      const b = d.getBoundingClientRect();
      const a = document.getElementById("s-update-action");
      return {
        width: Math.round(b.width),
        bottom: Math.round(b.bottom),
        text: d.textContent || "",
        action: a ? (a.textContent || "").trim() : "",
        dot: !document.getElementById("s-update-dot")?.hidden,
      };
    })()`,
  );

  const report = {
    checked: {
      phase: checked.phase,
      version: checked.version,
      current: checked.current,
      changes: checked.changes,
      error: checked.error,
    },
    apply: result,
    beforeApply,
    final: opts.updates.get(),
    settingsRow: probe,
  };
  await writeFile(`${opts.outDir}/report.json`, JSON.stringify(report, null, 2), "utf8");
  console.log("[smoke:update] " + JSON.stringify(report));

  await wait(200);
  app.exit(0);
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
