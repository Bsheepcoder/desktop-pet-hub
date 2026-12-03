/**
 * 主进程的状态宿主。
 *
 * 只有这一个入口能改状态——现在由调试面板灌，将来由适配器灌。
 * 渲染进程永远不持有"当前状态"，它只画收到的指令。
 */

import {
  StateMachine,
  explainGroup,
  isUnifiedState,
  pickGroup,
  type Transition,
  type UnifiedState,
} from "@desktop-pet/core";

import type { CharacterView } from "../shared/ipc";
import type { ImportedCharacter } from "./character-store";

const TICK_MS = 100;
const LOG_LIMIT = 30;

export interface StateHostEvents {
  onStatus: () => void;
  /** 角色被换掉时通知外壳（它需要把新的动作表推给渲染层）。 */
  onCharacter: (character: CharacterView | undefined) => void;
}

export class StateHost {
  private machine: StateMachine;
  private character: ImportedCharacter | undefined;
  private timer: NodeJS.Timeout | undefined;
  private group: string | undefined;
  private actionFile: string | undefined;
  private readonly log: { at: number; from: string; to: UnifiedState; reason: string }[] = [];

  constructor(
    private readonly emit: (state: UnifiedState, group: string | undefined, actionFile: string | undefined) => void,
    private readonly events: StateHostEvents,
    options: { disableDecay?: boolean } = {},
  ) {
    this.machine = new StateMachine(Date.now(), {
      disableDecay: options.disableDecay ?? true,
    });
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  setCharacter(character: ImportedCharacter | undefined): void {
    this.character = character;
    // 先推角色再重算：否则渲染层可能收到“播 X 组”却还不知道 X 组有哪些动作
    this.events.onCharacter(character?.view);
    this.recompute(true);
  }

  getCharacter(): CharacterView | undefined {
    return this.character?.view;
  }

  /**
   * 唯一的状态入口。`source` 只用于诊断显示，不参与裁决。
   */
  apply(state: unknown, source = "panel"): void {
    if (!isUnifiedState(state)) {
      this.log.unshift({
        at: Date.now(),
        from: String(state),
        to: this.machine.snapshot().state,
        reason: "非法状态，已忽略",
      });
      this.trimLog();
      this.events.onStatus();
      return;
    }

    const before = this.machine.snapshot().state;
    const t = this.machine.apply(state, Date.now());
    if (t) {
      this.record(t, source);
      this.recompute();
    } else if (before === state) {
      // 同态重复：只刷心跳，不记日志（否则面板会被重复项刷屏）
      this.events.onStatus();
    } else {
      this.log.unshift({
        at: Date.now(),
        from: source,
        to: state,
        reason: `排队中（当前 ${before} 未满驻留）`,
      });
      this.trimLog();
      this.events.onStatus();
    }
  }

  /** 随机灌一批，用于验证"高频事件不会把画面刷成幻灯片"。 */
  flood(count: number, states: readonly UnifiedState[]): void {
    for (let i = 0; i < count; i += 1) {
      const s = states[Math.floor(Math.random() * states.length)];
      if (s) this.apply(s, "flood");
    }
  }

  status() {
    const snap = this.machine.snapshot();
    return {
      state: snap.state,
      pending: snap.pending,
      group: this.group,
      actionFile: this.actionFile,
      character: this.character
        ? {
            id: this.character.view.id,
            name: this.character.view.name,
            groups: this.character.view.groups,
          }
        : undefined,
      log: this.log,
    };
  }

  private tick(): void {
    const transitions = this.machine.tick(Date.now());
    if (transitions.length === 0) return;
    for (const t of transitions) this.record(t, "tick");
    this.recompute();
  }

  private record(t: Transition, source: string): void {
    this.log.unshift({
      at: t.at,
      from: `${source}: ${t.from}`,
      to: t.to,
      reason: REASON_TEXT[t.reason] ?? t.reason,
    });
    this.trimLog();
  }

  private trimLog(): void {
    if (this.log.length > LOG_LIMIT) this.log.length = LOG_LIMIT;
  }

  /** 状态或角色变化后，重新解析"该播哪个组、哪个文件"。 */
  private recompute(force = false): void {
    const state = this.machine.snapshot().state;
    const character = this.character;

    if (!character) {
      this.group = undefined;
      this.actionFile = undefined;
      this.emit(state, undefined, undefined);
      this.events.onStatus();
      return;
    }

    const available = new Set(character.view.groups);
    const explained = explainGroup(state, available);
    const group = explained.group;

    if (!group) {
      // 连 idle 都没有：冻结首帧，别弹框
      this.group = undefined;
      this.actionFile = undefined;
      this.emit(state, undefined, undefined);
      this.events.onStatus();
      return;
    }

    const action = character.view.actions.find((a) => a.group === group);
    const unchanged = !force && group === this.group && action?.name === this.actionFile;
    this.group = group;
    this.actionFile = action?.name;

    if (unchanged) return;
    this.emit(state, group, action?.name);
    this.events.onStatus();
  }
}

const REASON_TEXT: Record<string, string> = {
  dwell: "驻留期满",
  preempt: "高优先级插队",
  decay: "心跳超时",
  terminal: "终态回落",
  initial: "初始",
};

/** 给外部（面板）看"这个包现在会怎么映射"的辅助。 */
export function previewMapping(view: CharacterView, state: UnifiedState): string | undefined {
  return pickGroup(state, new Set(view.groups));
}
