export const frame = { width: 1600, height: 1100, title: "宠坞 · 四层架构" };

import dafiyu from "../assets/dafiyu.png";
import { Band, Mod, LinkBand } from "../components/FourLayers";

export default function FourLayerArchitecture() {
	return (
		<div className="flex h-full flex-col bg-surface px-14 py-10 text-surface-foreground">
			<header className="flex items-start justify-between">
				<div>
					<div className="font-mono text-[10px] tracking-[0.18em] text-quiet">
						DESKTOP-PET-HUB · v0.1.0 · 按四模块划分 · 按源码绘制
					</div>
					<h1 className="mt-2 font-display text-[38px] leading-tight font-semibold tracking-tight">
						四层各管一件事，只通过三个口子说话
					</h1>
					<p className="mt-2 max-w-[780px] text-[12px] leading-relaxed text-muted">
						方向自下而上：运行层托住程序，插件层送来事件，路由层裁决该播什么，渲染层只负责画。
						虚线那一层是接缝——一阶段不接 Agent，状态由调试面板灌入。
					</p>
				</div>
				<img src={dafiyu} alt="内置角色大肥鱼" className="h-[80px] w-auto opacity-90" />
			</header>

			<main className="mt-6 flex min-h-0 flex-1 flex-col justify-between">
				{/* 01 渲染层 */}
				<Band
					no="01"
					en="RENDER"
					name="角色渲染层"
					status="已实现 · 只画指令，不持有状态"
					claim="收到「播哪段」就换源：两个 video 静默预载后交叉淡化 120ms，换源不黑帧。"
				>
					<Mod name="renderer/pet/pet.ts" meta="255 行 · 无框架" note="双 video + 命中框 + 拖动" accent />
					<Mod name="renderer/debug/" meta="610 行 · 五视图面板" note="900×560 固定窗" />
					<Mod name="preload/" meta="pet 24 + debug 44 行" note="contextBridge 白名单" />
					<Mod name="media-protocol.ts" meta="148 行 · pet-media://" note="白名单根 + Range" />
					<Mod name="renderer/pet/pet.css" meta="透明舞台 · 无边框" note="点击穿透由主进程判" />
				</Band>

				<LinkBand label="PetCommand · set-state / set-character" detail="主进程 → 渲染 · 单向指令" />

				{/* 02 路由层 */}
				<Band
					no="02"
					en="ROUTER"
					name="场景动作路由层"
					status="已实现 · 8 态唯一真相"
					claim="状态→组名→具体动作，两级回落。低优先级等驻留、高优先级插队、驻留期只记最后一个。"
				>
					<Mod name="core/state.ts" meta="59 行 · 8 个统一态" note="优先级 + 驻留 + 衰减" accent />
					<Mod name="core/machine.ts" meta="129 行 · 状态机" note="时钟注入 · 可纯 node 测" />
					<Mod name="core/mapping.ts" meta="62 行 · 组名回落链" note="数据驱动，不改代码" />
					<Mod name="main/state-host.ts" meta="262 行 · 唯一写入点" note="apply() · recompute()" accent />
					<Mod name="main/character-store.ts" meta="542 行 · 包→动作表" note="状态词表翻译" />
				</Band>

				<LinkBand label="StateHost.apply(state, source)" detail="唯一状态入口 · source 只做诊断" ghost />

				{/* 03 插件层 —— 接缝，不是实体 */}
				<Band
					no="03"
					en="PLUGIN"
					name="Agent 插件层"
					status="尚未实现 · 只留了接缝"
					claim="一阶段不接 Agent。目前的状态源头是调试面板；接口已经留在 apply()，接插件时从此处灌事件，渲染层不用动。"
					cols={3}
					tone="ghost"
				>
					<Mod name="StateHost.apply()" ghost note="已有入口 · 现由面板灌 state:apply" />
					<Mod name="shared/ipc.ts" ghost note="契约已定义 UnifiedState，尚未有 Agent 消息类型" />
					<Mod name="面板「插件」视图" ghost note="五视图之一 · 一阶段明确为空位" />
				</Band>

				<LinkBand label="IPC / 窗口 / 文件 / 时钟" detail="运行层托住上面三层" />

				{/* 04 系统运行层 */}
				<Band
					no="04"
					en="RUNTIME"
					name="系统运行层"
					status="已实现 · Electron 全权限"
					claim="建窗、注册协议、接 IPC、落盘、热更新。平台差异只集中在 pet-window.ts，其余两端同构。"
				>
					<Mod name="main/main.ts" meta="696 行 · 入口" note="协议→建窗→装配→IPC" accent />
					<Mod name="main/pet-window.ts" meta="263 行 · 透明窗" note="穿透/拖动 · 4 处平台分支" />
					<Mod name="main/settings.ts" meta="141 行 · settings.json" note="读失败回落默认" />
					<Mod name="main/update.ts" meta="821 行 · 本地热更" note="staging→applied→回滚" />
					<Mod name="main/dev-panel.ts" meta="242 行 · 面板窗" note="调试事件真日志" />
				</Band>
			</main>

			<footer className="mt-5 flex items-baseline justify-between border-t border-line pt-3">
				<span className="font-mono text-[10px] tracking-[0.1em] text-quiet">
					三个口子：PetCommand（下发画面） · apply()（灌状态） · IPC 契约（两端共用）
				</span>
				<span className="font-mono text-[10px] tracking-[0.1em] text-quiet">4,525 行 · 53 项测试 · 2026-12-04</span>
			</footer>
		</div>
	);
}
