/**
 * 比例：一条轨道，一个把手，两端各一个字。
 *
 * 这个组件就是整个产品设计语言的样本，三条都在这：
 *  1. **不填数字**。百分比要求用户先知道"多大算标准"才能读懂那个数；这里
 *     只给"小"和"大"两个字，眼睛一对比就有答案。
 *  2. **一个组件，不是两个按钮**。一个值要靠 −/＋ 才能改，本身就是失败：
 *     那是把"离散"的旧模型硬套在"连续"的量上。
 *  3. **默认值不写成字**。轨道上那枚刻痕就是默认位置——回到哪儿看得见，
 *     不需要再写一句"默认 100%"。
 */
export function Slider({
	value = 50,
	defaultValue = 50,
}: {
	/** 0–100，只表示把手在轨道上的位置，不是给用户看的数字。 */
	value?: number;
	defaultValue?: number;
}) {
	return (
		<div className="flex w-[172px] shrink-0 items-center gap-3">
			<span className="shrink-0 text-[11px] leading-none text-quiet">小</span>

			<span className="relative flex h-[18px] flex-1 items-center">
				<span className="absolute inset-x-0 h-[3px] rounded-full bg-line" />
				<span
					className="absolute left-0 h-[3px] rounded-full bg-primary"
					style={{ width: `${value}%` }}
				/>
				{/* 默认位置：一道刻痕，占满轨道高度，像刻度不像文字 */}
				<span
					className="absolute h-[9px] w-[1.5px] rounded-full"
					style={{ left: `${defaultValue}%`, background: "var(--color-surface)" }}
				/>
				<span
					className="t-slide absolute size-[13px] rounded-full bg-primary"
					style={{
						left: `calc(${value}% - 6.5px)`,
						boxShadow: "0 1px 4px rgba(0, 0, 0, 0.45)",
					}}
				/>
			</span>

			<span className="shrink-0 text-[11px] leading-none text-quiet">大</span>
		</div>
	);
}
