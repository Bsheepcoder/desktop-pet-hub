/**
 * 分段选择器：滑块是**同一块**在移动，不是三个按钮各自换底色。
 *
 * 这是这一版里唯一的动效主角——切档、切明暗，你看到的是一块玉色在滑，
 * 而不是三个方块闪一下。实现上滑块绝对定位 + translateX(i*100%)，
 * 位移交给 `.t-slide` 的 cubic-bezier(0.22,1,0.36,1)：起步快、收尾软。
 */
export function Segmented({
	items,
	value,
	className = "",
}: {
	items: { value: string; label: string; icon?: string }[];
	value: string;
	className?: string;
}) {
	const index = Math.max(
		0,
		items.findIndex((i) => i.value === value),
	);
	const n = items.length;

	return (
		<div className={`relative flex rounded-[9px] bg-surface p-1 ${className}`}>
			<span
				aria-hidden
				className="t-slide pointer-events-none absolute top-1 bottom-1 left-1 rounded-[6px] bg-primary"
				style={{
					width: `calc((100% - 8px) / ${n})`,
					transform: `translateX(${index * 100}%)`,
				}}
			/>
			{items.map((item) => {
				const on = item.value === value;
				return (
					<span
						key={item.value}
						className={`t-press relative z-10 flex h-[26px] flex-1 items-center justify-center gap-1.5 rounded-[6px] text-[12px] ${
							on ? "font-medium text-primary-foreground" : "text-muted hover:text-surface-foreground"
						}`}
					>
						{item.icon ? <span className={`${item.icon} size-3.5`} /> : null}
						{item.label}
					</span>
				);
			})}
		</div>
	);
}
