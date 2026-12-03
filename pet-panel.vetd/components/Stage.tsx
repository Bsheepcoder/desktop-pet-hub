import type { ReactNode } from "react";

/**
 * 舞台：一个从窗口里往里看的小空间。
 *
 * 所有颜色都在 theme.css 的 `.stage-*` 里，这里只负责叠层次序——因为
 * 明暗两套主题换的是光，不是结构。角色贴在底部（脚在地面上），不进居中，
 * 居中会让它看起来像个图标，而不是站在一个地方。
 *
 * 空态不用它：那里没有角色，就不该画一个"等灯打亮的空景"。
 */
export function Stage({ children }: { children: ReactNode }) {
	return (
		<div className="stage relative h-full overflow-hidden rounded-[18px]">
			{/* 远：顶光，光从上方落下来 */}
			<div className="stage-light pointer-events-none absolute inset-0" />
			{/* 中：她身后的背光，把轮廓从背景里推出来 */}
			<div className="stage-back pointer-events-none absolute inset-0" />
			{/* 中：地面，暗示有个平面 */}
			<div className="stage-floor pointer-events-none absolute inset-0" />

			<div className="relative flex h-full items-end justify-center pb-[18px]">{children}</div>

			{/* 近：四周暗角，把空间收住。放在角色上面，所以她脚边也被微微压暗 */}
			<div className="stage-vignette pointer-events-none absolute inset-0" />
		</div>
	);
}
