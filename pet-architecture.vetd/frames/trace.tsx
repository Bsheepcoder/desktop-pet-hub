export const frame = { width: 1600, height: 500, title: "宠坞 · 状态穿层轨迹" };

import { Mod } from "../components/FourLayers";

const STATIONS = [
	{
		no: "03",
		en: "PLUGIN",
		name: "插件层",
		where: "尚未实现 · 接缝在 state-host.apply()",
		body: "接 Agent 后事件从这里进来。今天替代它的是调试面板的 state:apply，灌进去的是同一个 UnifiedState。",
		code: 'apply(state, source = "panel")',
		ghost: true,
	},
	{
		no: "02",
		en: "ROUTER",
		name: "路由层",
		where: "core/machine.ts + core/mapping.ts + state-host.ts",
		body: "先裁决态：优先级、400ms/3000ms 驻留、90s/5min 衰减。再解析组名：按回落链取包里第一个存在的组；连 idle 都没有就冻结首帧。",
		code: "waiting → alert → work → idle",
	},
	{
		no: "01",
		en: "RENDER",
		name: "渲染层",
		where: "renderer/pet/pet.ts · 主进程不参与动画",
		body: "收到 set-state 后查动作表，preload 静默预载到 spare，playing 后同时改透明度。同动作不重播，用户刚碰过 1s 内不换镜。",
		code: "crossfadeTo(action) · 120ms",
	},
];

export default function Trace() {
	return (
		<div className="flex h-full flex-col bg-surface px-14 py-10 text-surface-foreground">
			<header>
				<div className="font-mono text-[10px] tracking-[0.18em] text-quiet">
						TRACE · 一条 waiting 事件穿过三层
				</div>
				<h1 className="mt-2 font-display text-[36px] leading-tight font-semibold tracking-tight">
					状态从哪来，到哪停
				</h1>
				<p className="mt-2 max-w-[860px] text-[12px] leading-relaxed text-muted">
					运行层提供窗口、时钟和 IPC；下面这条线只画事件走过的地方。
					所有状态都在路由层变成「组名 + 动作文件」，渲染层拿到的从始至终只有指令。
				</p>
			</header>

			<div className="mt-7 grid min-h-0 flex-1 grid-cols-3 gap-6">
				{STATIONS.map((s, i) => (
					<div key={s.no} className="relative flex flex-col">
						<div className="flex items-baseline gap-3">
							<span className="font-mono text-[11px] tracking-[0.16em] text-primary">
								{s.no} / {s.en}
							</span>
							{i < STATIONS.length - 1 ? (
								<span className="ml-auto font-mono text-[18px] leading-none text-primary/70">→</span>
							) : null}
						</div>
						<h2 className="mt-2 font-display text-[26px] font-semibold">{s.name}</h2>
						<div className="mt-3">
							<Mod
								name={s.where}
								meta={s.ghost ? "接缝 · 未实现" : "真实文件"}
								ghost={s.ghost}
								accent={!s.ghost}
							/>
						</div>
						<p className="mt-4 text-[13px] leading-relaxed text-muted">{s.body}</p>
<div className="mt-5 rounded-md bg-panel px-3 py-2 font-mono text-[11px] text-surface-foreground/85">
							{s.code}
						</div>
					</div>
				))}
			</div>

			<footer className="mt-6 flex items-baseline justify-between border-t border-line pt-3">
				<span className="font-mono text-[10px] tracking-[0.1em] text-quiet">
					状态权属在主进程 · 渲染进程永不持有当前状态
				</span>
				<span className="font-mono text-[10px] tracking-[0.1em] text-quiet">
					8 态 · 两级回落 · 两个 video
				</span>
			</footer>
		</div>
	);
}
