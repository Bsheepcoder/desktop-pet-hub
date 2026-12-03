import { Link } from "react-router";

import { NavTile, Toggle } from "./Controls";
import { Slider } from "./Slider";
import { stateOf } from "./states";

/**
 * 主面板的右栏：它是谁、它现在怎么样、最常改的两个设置、三个去处。
 *
 * 这里不再出现角色图——图永远在左栏（外壳负责）。右栏只放字。
 * 所以"所有面板左侧不变"不是靠每个屏自己画一遍，而是靠这里干脆没有。
 */
export function PanelBody() {
	const s = stateOf("idle");

	return (
		<div className="flex h-full flex-col">
			{/* 状态句：整屏最先读到的六个字 */}
			<div className="flex items-center gap-2.5">
				<span
					className="size-[7px] shrink-0 rounded-full bg-primary"
					style={{
						boxShadow: "0 0 0 4px color-mix(in oklab, var(--color-primary) 18%, transparent)",
					}}
				/>
				<span className="text-[13px] leading-none font-medium">{s.label}</span>
				<span className="text-[13px] leading-none text-muted">{s.gloss}</span>
			</div>

			<h1 className="mt-4 font-display text-[30px] leading-none font-semibold tracking-tight">
				大肥鱼
			</h1>
			<p className="mt-2 text-[12.5px] leading-none text-muted">内置角色 · 内测版</p>
			<p className="mt-3 max-w-[330px] text-[13px] leading-relaxed text-muted">
				住在桌面右下角，拖到哪儿就记在哪儿。
			</p>

			<div className="mt-6 overflow-hidden rounded-card bg-panel">
				<div className="flex h-[64px] items-center justify-between px-4">
					<div>
						<p className="text-[13px] leading-none font-medium">比例</p>
						<p className="mt-1.5 text-[11.5px] leading-none text-muted">默认是它本来的大小</p>
					</div>
					<Slider value={50} />
				</div>

				<div className="ml-4 h-px bg-line" />

				<div className="flex h-[64px] items-center justify-between px-4">
					<div>
						<p className="text-[13px] leading-none font-medium">开机自启</p>
						<p className="mt-1.5 text-[11.5px] leading-none text-muted">开机后自己出现</p>
					</div>
					<Toggle on />
				</div>
			</div>

			{/* 三个去处钉在底部。只有它们能离开主面板。 */}
			<div className="mt-auto grid grid-cols-3 gap-2.5">
				<Link to="/library" className="block">
					<NavTile icon="icon-[lucide--library]" label="角色库" note="2 个角色" />
				</Link>
				<Link to="/plugins" className="block">
					<NavTile icon="icon-[lucide--puzzle]" label="插件" note="空着" />
				</Link>
				<Link to="/settings" className="block">
					<NavTile icon="icon-[lucide--sliders-horizontal]" label="设置" note="外观与调试" />
				</Link>
			</div>
		</div>
	);
}
