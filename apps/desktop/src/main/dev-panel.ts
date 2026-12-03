/**
 * 设置 / 调试面板窗口。
 *
 * 它同时是 MVP 的验收工具："没有 Agent 也能验证兼容性"这句话靠它成立。
 */

import { BrowserWindow, dialog } from "electron";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { PackError, importPack } from "./character-store";
import type { StateHost } from "./state-host";

export class DevPanel {
  private win: BrowserWindow | undefined;

  constructor(
    private readonly opts: {
      preloadPath: string;
      htmlPath: string;
      charactersRoot: string;
      host: StateHost;
      onCharacterImported: () => void;
    },
  ) {}

  open(): void {
    if (this.win && !this.win.isDestroyed()) {
      this.win.show();
      this.win.focus();
      return;
    }

    this.win = new BrowserWindow({
      width: 560,
      height: 760,
      title: "Desktop Pet — 调试面板",
      show: false,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        preload: this.opts.preloadPath,
      },
    });

    this.win.setMenuBarVisibility(false);
    this.win.once("ready-to-show", () => this.win?.show());
    void this.win.loadFile(this.opts.htmlPath);
    this.win.webContents.on("did-finish-load", () => this.pushStatus());
    this.win.on("closed", () => {
      this.win = undefined;
    });
  }

  /** 弹出文件选择 → 导入 → 通知主流程。 */
  async pickAndImport(): Promise<{ ok: boolean; message: string }> {
    const picked = await dialog.showOpenDialog({
      title: "选择角色包",
      filters: [{ name: "角色包", extensions: ["zip", "petpkg"] }],
      properties: ["openFile"],
    });

    if (picked.canceled || picked.filePaths.length === 0) {
      return { ok: false, message: "已取消" };
    }
    const first = picked.filePaths[0];
    if (!first) return { ok: false, message: "已取消" };
    return this.importFromPath(first);
  }

  async importFromPath(file: string): Promise<{ ok: boolean; message: string }> {
    try {
      const bytes = await readFile(file);
      const character = await importPack(new Uint8Array(bytes), this.opts.charactersRoot);
      this.opts.host.setCharacter(character);
      this.opts.onCharacterImported();
      this.pushStatus();
      return {
        ok: true,
        message: `已导入：${character.view.name}（${character.view.actions.length} 个动作，组：${character.view.groups.join(" / ")}）`,
      };
    } catch (e) {
      const message = e instanceof PackError ? e.message : `导入失败：${String(e)}`;
      this.pushStatus();
      return { ok: false, message };
    }
  }

  pushStatus(): void {
    if (!this.win || this.win.isDestroyed()) return;
    this.win.webContents.send("debug:status", this.opts.host.status());
  }
}
