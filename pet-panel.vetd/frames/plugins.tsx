export const frame = { width: 900, height: 560, title: "插件" };

import { BackLink } from "../components/BackLink";

/**
 * 插件：一个诚实的空位。
 *
 * 一阶段只有一只宠物——没有小工具、没有第三方能力，所以这一屏不假装有东西：
 * 它说明"这里留给什么"和"为什么现在空着"，然后把该说的话说完就结束。
 * 画一排假的插件卡片比空着更容易，但那是在给用户承诺不存在的东西。
 */
export default function Plugins() {
	return (
		<div className="flex h-full flex-col">
			<header className="flex items-baseline justify-between">
				<div className="flex items-baseline gap-3">
					<h1 className="font-display text-[22px] leading-none font-semibold tracking-tight">
						插件
					</h1>
					<span className="text-[11.5px] leading-none text-muted">0 个</span>
				</div>
				<BackLink to="/" label="面板" />
			</header>

			<div className="mt-6 flex flex-1 flex-col items-center justify-center rounded-card border border-dashed border-line px-8 text-center">
				<span className="icon-[lucide--puzzle] size-6 text-tick" />
				<p className="mt-4 text-[13.5px] leading-none font-medium">还没有插件</p>
				<p className="mt-3 max-w-[300px] text-[12px] leading-relaxed text-muted">
					一阶段只做一只宠物：会动、会回应、记得住位置。
					插件位留给二阶段——接上 Agent 之后，这里才会亮起来。
				</p>
			</div>

			<p className="mt-auto max-w-[400px] text-[11.5px] leading-relaxed text-quiet">
				不打算做插件商店，也不做下载。能装进来的只有你自己放进来的东西。
			</p>
		</div>
	);
}
