/**
 * 调试面板。
 *
 * 这个面板是本项目的"证据工具"：它把"收到什么 → 判成什么 → 播的哪个组"
 * 三件事同时摆在屏幕上。将来接 Agent 时，判断问题出在观测还是渲染，就看它。
 */

import type { DebugBridge, DebugStatus, UnifiedState } from "../../shared/ipc";

const bridge: DebugBridge = window.debug;

const STATE_LABEL: Record<UnifiedState, string> = {
  offline: "离线",
  idle: "待机",
  thinking: "思考",
  working: "干活",
  waiting: "等你",
  done: "完成",
  paused: "暂停",
  error: "出错",
};

const statesEl = document.getElementById("states") as HTMLDivElement;
const logEl = document.getElementById("log") as HTMLDivElement;
const msgEl = document.getElementById("msg") as HTMLParagraphElement;

const kState = document.getElementById("k-state") as HTMLElement;
const kPending = document.getElementById("k-pending") as HTMLElement;
const kGroup = document.getElementById("k-group") as HTMLElement;
const kAction = document.getElementById("k-action") as HTMLElement;
const kChar = document.getElementById("k-char") as HTMLElement;
const kGroups = document.getElementById("k-groups") as HTMLElement;

const buttons = new Map<UnifiedState, HTMLButtonElement>();

for (const [state, label] of Object.entries(STATE_LABEL) as [UnifiedState, string][]) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.textContent = label;
  btn.dataset.state = state;
  btn.title = state;
  btn.addEventListener("click", () => bridge.setState(state));
  statesEl.appendChild(btn);
  buttons.set(state, btn);
}

(document.getElementById("import") as HTMLButtonElement).addEventListener("click", async () => {
  msgEl.classList.remove("warn");
  msgEl.textContent = "导入中…";
  const result = await bridge.importPack();
  msgEl.textContent = result.message;
  if (!result.ok) msgEl.classList.add("warn");
});

(document.getElementById("flood") as HTMLButtonElement).addEventListener("click", () => {
  bridge.flood(30);
});

(document.getElementById("reset") as HTMLButtonElement).addEventListener("click", () => {
  bridge.setState("idle");
});

function render(status: DebugStatus): void {
  kState.textContent = `${STATE_LABEL[status.state]} (${status.state})`;
  kPending.textContent = status.pending ?? "—";
  kGroup.textContent = status.group ?? "（无可用组，冻结首帧）";
  kAction.textContent = status.actionFile ?? "—";
  kChar.textContent = status.character ? `${status.character.name}` : "未导入";
  kGroups.textContent = status.character?.groups.join(" / ") ?? "—";

  for (const [state, btn] of buttons) {
    btn.classList.toggle("active", state === status.state);
  }

  logEl.replaceChildren(
    ...status.log.map((row) => {
      const div = document.createElement("div");
      const t = document.createElement("span");
      t.className = "t";
      t.textContent = new Date(row.at).toLocaleTimeString("zh-CN", { hour12: false });
      const m = document.createElement("span");
      m.textContent = `${row.from} → ${row.to}（${row.reason}）`;
      div.append(t, m);
      return div;
    }),
  );
}

bridge.onStatus(render);
void bridge.getStatus().then(render);
