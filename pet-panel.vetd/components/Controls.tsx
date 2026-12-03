/**
 * 两个小组件：开关和入口瓦片。
 *
 * 开关的圆点位移用 `.t-slide`（和分段选择器同一条曲线），所以整个面板里
 * "东西在动"只有一种节奏——这是"统一"里最容易被忽略的那一半。
 */
export function Toggle({ on }: { on: boolean }) {
	return (
		<span
			className={`t-theme flex h-[18px] w-[32px] shrink-0 items-center rounded-full p-[3px] ${
				on ? "bg-primary" : "bg-line"
			}`}
		>
			<span
				className={`t-slide size-3 rounded-full ${
					on ? "ml-auto bg-primary-foreground" : "bg-tick"
				}`}
			/>
		</span>
	);
}

/** 常用区里的入口：图标在文字前面，不做"彩色图标方块"那一套。 */
export function NavTile({
	icon,
	label,
	note,
}: {
	icon: string;
	label: string;
	note: string;
}) {
	return (
		<div className="t-press flex h-[76px] items-center gap-2.5 rounded-card bg-panel px-3.5 hover:bg-line">
			<span className={`${icon} size-4 shrink-0 text-muted`} />
			<span className="flex min-w-0 flex-col">
				<span className="text-[13px] leading-none font-medium">{label}</span>
				<span className="mt-1.5 truncate text-[11px] leading-none text-quiet">{note}</span>
			</span>
			<span className="icon-[lucide--chevron-right] ml-auto size-3.5 shrink-0 text-tick" />
		</div>
	);
}
