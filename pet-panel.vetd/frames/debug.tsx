export const frame = { width: 900, height: 560, title: "调试视图" };

import { BackLink } from "../components/BackLink";
import { Ladder } from "../components/Ladder";

/**
 * 全是真数据：这张回落链就是 core 里 DEFAULT_GROUP_MAPPING 的 thinking 一行，
 * 而大肥鱼的包只有 alert / idle / rest 三组——所以 think 和 work 都会被划掉。
 */
const CHAIN = ["think", "work", "idle"];
const OWNED = ["alert", "idle", "rest"];

const LOG = [
	{ at: "14:22:07", from: "idle", to: "thinking", why: "驻留期满" },
	{ at: "14:19:41", from: "done", to: "idle", why: "终态回落" },
	{ at: "14:19:38", from: "working", to: "done", why: "驻留期满" },
	{ at: "14:16:02", from: "idle", to: "working", why: "高优先级插队" },
];

export default function Debug() {
	const group = CHAIN.find((g) => OWNED.includes(g));

	return (
		<div className="flex h-full flex-col">
			<header className="flex items-baseline justify-between">
				<div className="flex items-baseline gap-2.5">
					<h1 className="font-display text-[22px] leading-none font-semibold tracking-tight">
						调试
					</h1>
					<span className="text-[11px] leading-none text-quiet">alert / idle / rest</span>
				</div>
				<BackLink to="/settings" label="设置" />
			</header>

			<div className="mt-6 flex min-h-0 flex-1 gap-6">
				{/* 梯子 */}
				<div className="flex w-[196px] shrink-0 flex-col">
					<p className="mb-2.5 text-[11px] leading-none text-quiet">点一格就灌一个状态</p>
					<Ladder current="thinking" />
				</div>

				{/* 为什么播这个 + 当前值 + 事件 */}
				<div className="flex min-w-0 flex-1 flex-col gap-4">
					<div>
						<p className="text-[11px] leading-none text-quiet">为什么播这个</p>
						<div className="mt-2.5 flex flex-wrap items-center gap-1.5">
							{CHAIN.map((g, i) => {
								const won = g === group;
								return (
									<span key={g} className="flex items-center gap-1.5">
										{i > 0 ? <span className="text-[11px] text-quiet">→</span> : null}
										<span
											className={`rounded-[5px] px-2 py-1 text-[11px] leading-none ${
												won
													? "bg-primary font-medium text-primary-foreground"
													: "bg-line text-quiet line-through"
											}`}
										>
											{g}
										</span>
									</span>
								);
							})}
						</div>
						<p className="mt-2.5 text-[11.5px] leading-relaxed text-muted">
							「思考」要 <span className="text-surface-foreground">think</span>，包里没有；掉到{" "}
							<span className="text-surface-foreground">idle</span>。
						</p>
					</div>

					<div className="rounded-card bg-panel px-3.5 py-2.5">
						{[
							["状态", "思考（thinking）"],
							["排队", "无"],
							["动作组", "idle"],
							["动作", "东张西望"],
							["已有组", "alert / idle / rest"],
						].map(([k, v]) => (
							<div key={k} className="flex items-baseline gap-3 py-[2px]">
								<span className="w-[44px] shrink-0 text-[11px] leading-none text-quiet">{k}</span>
								<span className="truncate text-[11.5px] leading-none tabular-nums">{v}</span>
							</div>
						))}
					</div>

					<div className="flex min-h-0 flex-1 flex-col">
						<div className="flex items-baseline justify-between">
							<p className="text-[11px] leading-none text-quiet">事件</p>
							<span className="text-[11px] leading-none text-quiet tabular-nums">4 / 30</span>
						</div>
						<div className="mt-1.5 flex flex-col gap-[1px]">
							{LOG.map((row, i) => (
								<div key={row.at} className="flex items-baseline gap-2 py-[2px] text-[11px]">
									<span className="shrink-0 text-quiet tabular-nums">{row.at}</span>
									<span className="truncate text-muted">
										{row.from} <span className="text-quiet">→</span>{" "}
										<span className={i === 0 ? "text-primary" : "text-surface-foreground"}>
											{row.to}
										</span>
									</span>
									<span className="ml-auto shrink-0 text-[11px] text-quiet">{row.why}</span>
								</div>
							))}
						</div>
					</div>
				</div>
			</div>
		</div>
	);
}
