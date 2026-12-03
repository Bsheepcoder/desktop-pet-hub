/**
 * 8 个统一状态的文案表。三屏共用一份——状态名不是文案，是 core 里的枚举值。
 *
 * `n` 是 STATE_PRIORITY：待机 1、等你 7、离线 0。
 * 调试屏的梯子长度直接由它算出来，所以这张表改了梯子会跟着变。
 */
export const STATES = [
	{ key: "waiting", n: 7, label: "等你", gloss: "它需要你" },
	{ key: "error", n: 6, label: "出错", gloss: "出事了" },
	{ key: "paused", n: 5, label: "暂停", gloss: "被叫停了" },
	{ key: "working", n: 4, label: "干活", gloss: "真的在忙" },
	{ key: "thinking", n: 3, label: "思考", gloss: "在琢磨" },
	{ key: "done", n: 2, label: "完成", gloss: "刚收尾" },
	{ key: "idle", n: 1, label: "待机", gloss: "没新消息，就坐着" },
	{ key: "offline", n: 0, label: "离线", gloss: "它还没连上" },
] as const;

export type StateKey = (typeof STATES)[number]["key"];

export function stateOf(key: string) {
	return STATES.find((s) => s.key === key) ?? STATES[6];
}
