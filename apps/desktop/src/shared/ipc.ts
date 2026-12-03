/**
 * 主进程 ↔ 渲染进程的契约。
 *
 * 只有这一份类型，两端都从这里 import —— 任何一侧改字段，另一侧编译期就报错。
 */

import type { UnifiedState } from "@desktop-pet/core";

export type { UnifiedState };

export type Rect = { x: number; y: number; width: number; height: number };
export type Size = { width: number; height: number };

/** 主 → 桌宠页：唯一的状态入口。 */
export type PetCommand =
  | { type: "set-character"; character: CharacterView | undefined }
  | { type: "set-state"; state: UnifiedState; group: string | undefined; actionFile: string | undefined }
  | { type: "set-playback"; playing: boolean }
  | { type: "set-debug-frame"; enabled: boolean };

/** 桌宠页 → 主：布局与交互回执。 */
export interface PetBridge {
  reportContentSize(size: Size): void;
  reportVideoHitbox(hitbox: Rect | undefined): void;
  beginWindowMove(anchor: { x: number; y: number }): void;
  moveWindow(): void;
  endWindowMove(): void;
  openMenu(): void;
  openDebugPanel(): void;
  onCommand(cb: (cmd: PetCommand) => void): void;
  /** 当前已导入角色的动作清单（页面初始化时拉一次）。 */
  getCharacter(): Promise<CharacterView | undefined>;
}

export interface ActionView {
  /** 动作显示名，来自 character.json 的 `name`。 */
  name: string;
  /** 动作组，决定它在哪个状态下被选中。 */
  group: string;
  /** 可直接喂给 `<video src>` 的地址（自定义协议）。 */
  url: string;
  loop: boolean;
}

export interface CharacterView {
  id: string;
  name: string;
  description: string;
  actions: ActionView[];
  groups: string[];
}

/** 诊断面板 → 主。 */
export interface DebugBridge {
  setState(state: UnifiedState): void;
  flood(count: number): void;
  getStatus(): Promise<DebugStatus>;
  onStatus(cb: (s: DebugStatus) => void): void;
  importPack(): Promise<{ ok: boolean; message: string }>;
}

export interface DebugStatus {
  state: UnifiedState;
  pending: UnifiedState | undefined;
  group: string | undefined;
  actionFile: string | undefined;
  character: { id: string; name: string; groups: string[] } | undefined;
  /** 最近 30 条"收到什么 → 判成什么"。 */
  log: { at: number; from: string; to: UnifiedState; reason: string }[];
}
