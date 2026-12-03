import type { ReactNode } from "react";

export function SceneCard({
	index,
	zh,
	keyName,
	core,
	state,
	fallback,
	actions,
	note,
}: {
	index: string;
	zh: string;
	keyName: string;
	core: string;
	state: string;
	fallback?: string;
	actions: { name: string; key: string; loop?: boolean }[];
	note?: string;
}) {
	const empty = actions.length === 0;
	return (
		<section className="flex flex-col rounded-[12px] bg-panel/70 p-4">
			{/* 场景头 */}
			<div className="flex items-start justify-between">
				<div className="flex items-baseline gap-2.5">
					<span className="font-mono text-[10px] text-primary">{index}</span>
					<span className="font-display text-[21px] leading-tight font-semibold">{zh}</span>
					<span className="rounded bg-primary/10 px-1.5 py-0.5 font-mono text-[9px] text-primary">
						必备
					</span>
				</div>
				<span className="font-mono text-[10px] text-quiet">{keyName}/</span>
			</div>

			{/* 翻译链：包 key → core 组 → 统一状态 */}
			<div className="mt-2 flex items-center gap-2 font-mono text-[10px]">
				<span className="text-muted">{keyName}</span>
				<span className="text-quiet">→</span>
				<span className="text-muted">{core}</span>
				<span className="text-quiet">→</span>
				<span className="text-surface-foreground/85">{state}</span>
			</div>

			{/* 动作列表：一个场景可挂多个场景动作 */}
			<div className="mt-3 flex-1">
				<div className="mb-1.5 font-mono text-[9px] tracking-[0.12em] text-quiet">
					场景动作 · {actions.length}
				</div>
				{empty ? (
					<div className="flex h-[70px] flex-col items-center justify-center rounded-[8px] border border-dashed border-tick/70">
						<span className="font-mono text-[11px] text-muted">此组暂无动作</span>
						<span className="mt-1 font-mono text-[9px] text-quiet">
							运行时回落 {fallback}
						</span>
					</div>
				) : (
					<div className="flex flex-col gap-1.5">
						{actions.map((a) => (
							<div
								key={a.key}
								className="flex items-center justify-between rounded-[7px] bg-surface-raised px-2.5 py-1.5"
							>
								<div className="flex items-center gap-2">
									<span className="size-1.5 rounded-full bg-primary/70" />
									<span className="text-[12px] text-surface-foreground">{a.name}</span>
								</div>
								<div className="flex items-center gap-2">
									{a.loop ? <span className="font-mono text-[9px] text-quiet">循环</span> : null}
									<span className="font-mono text-[9px] text-muted">{a.key}</span>
								</div>
							</div>
						))}
						<div className="flex items-center justify-center rounded-[7px] border border-dashed border-tick/60 py-1.5 font-mono text-[10px] text-quiet">
							+ 添加场景动作
						</div>
					</div>
				)}
			</div>
			{note ? <p className="mt-2 text-[10px] leading-snug text-quiet">{note}</p> : null}
		</section>
	);
}

export function Slot({ name, detail, badge }: { name: string; detail: string; badge: string }) {
	return (
		<div className="flex flex-col rounded-[12px] border border-dashed border-tick p-4">
			<div className="flex items-center justify-between">
				<span className="font-display text-[15px] font-semibold text-muted">+ {name}</span>
				<span className="rounded bg-tick/20 px-1.5 py-0.5 font-mono text-[9px] text-muted">
					{badge}
				</span>
			</div>
			<p className="mt-2 text-[11px] leading-relaxed text-quiet">{detail}</p>
		</div>
	);
}

export function Rule({ n, title, body }: { n: string; title: string; body: ReactNode }) {
	return (
		<div className="flex gap-3">
			<span className="font-mono text-[11px] text-primary">{n}</span>
			<div>
				<div className="text-[12px] font-medium text-surface-foreground">{title}</div>
				<div className="mt-0.5 text-[11px] leading-relaxed text-muted">{body}</div>
			</div>
		</div>
	);
}
