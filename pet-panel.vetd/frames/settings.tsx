export const frame = { width: 900, height: 560, title: "设置" };

import { Link } from "react-router";

import { BackLink } from "../components/BackLink";
import { Toggle } from "../components/Controls";
import { Segmented } from "../components/Segmented";
import { Slider } from "../components/Slider";

/**
 * 设置：外观、比例、开机自启，最后是"调试视图"——它就藏在这里。
 *
 * 比例在主面板也有一份。这是故意的：它是唯一会被反复调的那一项，
 * 而设置页是"把所有东西看一遍"的地方，不是唯一入口。
 */
export default function Settings() {
	return (
		<div className="flex h-full flex-col">
			<header className="flex items-baseline justify-between">
				<h1 className="font-display text-[22px] leading-none font-semibold tracking-tight">设置</h1>
				<BackLink to="/" label="面板" />
			</header>

			<div className="mt-6 overflow-hidden rounded-card bg-panel">
				<div className="flex h-[68px] items-center justify-between gap-6 px-4">
					<div>
						<p className="text-[13px] leading-none font-medium">外观</p>
						<p className="mt-1.5 text-[11.5px] leading-none text-muted">
							跟随系统时，随系统深浅自动切换
						</p>
					</div>
					<Segmented
						className="w-[228px]"
						value="auto"
						items={[
							{ value: "auto", label: "跟随", icon: "icon-[lucide--monitor]" },
							{ value: "light", label: "亮", icon: "icon-[lucide--sun]" },
							{ value: "dark", label: "暗", icon: "icon-[lucide--moon]" },
						]}
					/>
				</div>

				<div className="ml-4 h-px bg-line" />

				<div className="flex h-[68px] items-center justify-between gap-6 px-4">
					<div>
						<p className="text-[13px] leading-none font-medium">比例</p>
						<p className="mt-1.5 text-[11.5px] leading-none text-muted">默认是它本来的大小</p>
					</div>
					<Slider value={50} />
				</div>

				<div className="ml-4 h-px bg-line" />

				<div className="flex h-[68px] items-center justify-between gap-6 px-4">
					<div>
						<p className="text-[13px] leading-none font-medium">开机自启</p>
						<p className="mt-1.5 text-[11.5px] leading-none text-muted">开机后自己出现</p>
					</div>
					<Toggle on={false} />
				</div>

				<div className="ml-4 h-px bg-line" />

				{/* 调试：藏在这里，不占主面板的任何位置 */}
				<Link
					to="/debug"
					className="t-press flex h-[62px] items-center justify-between gap-6 px-4 hover:bg-line"
				>
					<div className="flex items-baseline gap-2.5">
						<p className="text-[12.5px] leading-none text-muted">调试视图</p>
						<p className="text-[11px] leading-none text-quiet">回落链 · 事件</p>
					</div>
					<span className="icon-[lucide--chevron-right] size-3.5 text-tick" />
				</Link>
			</div>

			<div className="mt-auto flex items-center justify-between">
				<span className="text-[11.5px] leading-none text-quiet">v0.1.0 · 内测</span>
				<span className="t-press cursor-default text-[12px] leading-none text-muted hover:text-surface-foreground">
					退出
				</span>
			</div>
		</div>
	);
}
