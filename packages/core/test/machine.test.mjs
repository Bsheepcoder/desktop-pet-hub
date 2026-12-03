import assert from "node:assert/strict";
import { test } from "node:test";

import { StateMachine } from "../dist/machine.js";
import { MIN_DWELL_MS, TERMINAL_DWELL_MS } from "../dist/state.js";

test("初始为 offline", () => {
  const m = new StateMachine(0);
  assert.equal(m.snapshot().state, "offline");
});

test("低优先级切换要等驻留期满", () => {
  const m = new StateMachine(0);
  m.apply("working", 0); // offline(0) -> working(4)：更高，立刻生效
  assert.equal(m.snapshot().state, "working");

  // 驻留期内请求降到 thinking(3)：更低，进 pending
  assert.equal(m.apply("thinking", 100), undefined);
  assert.equal(m.snapshot().state, "working");
  assert.equal(m.snapshot().pending, "thinking");

  // 未满 400ms，不切
  assert.deepEqual(m.tick(MIN_DWELL_MS - 1), []);
  assert.equal(m.snapshot().state, "working");

  // 满 400ms，切过去
  const ticks = m.tick(MIN_DWELL_MS);
  assert.equal(ticks.length, 1);
  assert.equal(ticks[0]?.to, "thinking");
  assert.equal(ticks[0]?.reason, "dwell");
});

test("waiting 可以插队，不等驻留", () => {
  const m = new StateMachine(0);
  m.apply("working", 0);
  const t = m.apply("waiting", 10);
  assert.ok(t, "waiting 应当立即生效");
  assert.equal(t.reason, "preempt");
  assert.equal(m.snapshot().state, "waiting");
});

test("终态驻留 3 秒后回落 idle", () => {
  const m = new StateMachine(0);
  m.apply("done", 0);
  assert.equal(m.snapshot().state, "done");

  assert.deepEqual(m.tick(TERMINAL_DWELL_MS - 1), []);
  const ticks = m.tick(TERMINAL_DWELL_MS);
  assert.equal(ticks[0]?.to, "idle");
  assert.equal(ticks[0]?.reason, "terminal");
});

test("waiting 不衰减", () => {
  const m = new StateMachine(0);
  m.apply("waiting", 0);
  // 远超 5 分钟也不回 offline
  assert.deepEqual(m.tick(600_000), []);
  assert.equal(m.snapshot().state, "waiting");
});

test("90 秒无心跳回 idle，5 分钟回 offline", () => {
  const m = new StateMachine(0);
  m.apply("working", 0);
  assert.equal(m.snapshot().state, "working");

  const idleTicks = m.tick(90_000);
  assert.equal(idleTicks[0]?.to, "idle");
  assert.equal(idleTicks[0]?.reason, "decay");

  const offlineTicks = m.tick(300_000);
  assert.equal(offlineTicks[0]?.to, "offline");
});

test("驻留期内多个请求只保留最后一个", () => {
  const m = new StateMachine(0);
  m.apply("working", 0);
  m.apply("thinking", 50); // pending
  m.apply("done", 60); // 覆盖 pending
  m.apply("idle", 70); // 再覆盖
  assert.equal(m.snapshot().pending, "idle");
});

test("关闭衰减后不会自动回落", () => {
  const m = new StateMachine(0, { disableDecay: true });
  m.apply("working", 0);
  assert.deepEqual(m.tick(600_000), []);
  assert.equal(m.snapshot().state, "working");
});
