import { STATES } from "./states";

/**
 * 梯子：长度 = 优先级（0→7），不是装饰性的条形图。
 *
 * 最短那格是离线 0，最长那格是等你 7。点一格就灌一个状态——
 * 所以它是这一版里唯一"可以点"的数据可视化。
 */
export function Ladder({ current }: { current: string }) {
	return (
		<div className="flex flex-col gap-[2px]">
			{STATES.map((r) => {
				const on = r.key === current;
				return (
					<span
						key={r.key}
						className={`t-press flex h-[34px] items-center gap-2 rounded-[8px] pr-2 pl-1 ${
							on ? "bg-primary/12" : "hover:bg-panel"
						}`}
					>
						<span
							className={`t-theme flex h-[24px] shrink-0 items-center rounded-[6px] px-2 ${
								on ? "bg-primary" : "bg-line"
							}`}
							style={{ width: 34 + r.n * 12 }}
						>
							<span
								className={`text-[11.5px] leading-none whitespace-nowrap ${
									on ? "font-medium text-primary-foreground" : "text-muted"
								}`}
							>
								{r.label}
							</span>
						</span>
						<span
							className={`shrink-0 text-[11px] leading-none tabular-nums ${
								on ? "text-primary" : "text-tick"
							}`}
						>
							{r.n}
						</span>
						<span
							className={`ml-auto truncate text-[11px] leading-none ${
								on ? "text-muted" : "text-tick"
							}`}
						>
							{r.key}
						</span>
					</span>
				);
			})}
		</div>
	);
}
