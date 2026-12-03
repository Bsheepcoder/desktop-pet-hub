export const frame = { width: 900, height: 560, title: "角色库" };

import { BackLink } from "../components/BackLink";
import { CharacterTile } from "../components/Portrait";

/**
 * 角色库：只列"已经装在这里的包"，不做商店、不做下载。
 *
 * 右边这一栏只有 460 宽，所以用行不用卡片——三张 145px 的卡片放不下
 * 96px 的母图，行却能放得下名字、动作数和"使用中"三件事，而且更像"库"。
 */
export default function Library() {
	return (
		<div className="flex h-full flex-col">
			<header className="flex items-baseline justify-between">
				<div className="flex items-baseline gap-3">
					<h1 className="font-display text-[22px] leading-none font-semibold tracking-tight">
						角色库
					</h1>
					<span className="text-[11.5px] leading-none text-muted">2 个 · 内置 1</span>
				</div>
				<BackLink to="/" label="面板" />
			</header>

			<div className="mt-6 flex flex-col gap-2">
				{/* 使用中 */}
				<div className="flex h-[92px] items-center gap-4 rounded-card bg-panel px-4">
					<CharacterTile kind="fish" size={64} />
					<div className="flex min-w-0 flex-col">
						<p className="text-[13.5px] leading-none font-medium">大肥鱼</p>
						<p className="mt-2 text-[11.5px] leading-none text-quiet">
							内置 · alert / idle / rest
						</p>
					</div>
					<div className="ml-auto flex shrink-0 items-center gap-1.5">
						<span className="size-[5px] rounded-full bg-primary" />
						<span className="text-[11.5px] leading-none font-medium text-primary">使用中</span>
					</div>
				</div>

				{/* 可切换 */}
				<div className="t-press flex h-[92px] items-center gap-4 rounded-card bg-panel px-4 hover:bg-line">
					<CharacterTile kind="derder" size={64} />
					<div className="flex min-w-0 flex-col">
						<p className="text-[13.5px] leading-none font-medium">DerDer</p>
						<p className="mt-2 text-[11.5px] leading-none text-quiet">已导入 · 只有 idle</p>
					</div>
					<span className="ml-auto flex shrink-0 items-center gap-1.5 text-[11.5px] leading-none text-muted">
						<span className="icon-[lucide--repeat-2] size-3" />
						换成它
					</span>
				</div>

				{/* 空位 */}
				<div className="t-press flex h-[92px] items-center gap-4 rounded-card border border-dashed border-line px-4 transition-colors hover:bg-panel">
					<span className="flex size-[64px] items-center justify-center rounded-[14px] bg-panel">
						<span className="icon-[lucide--plus] size-5 text-quiet" />
					</span>
					<div className="flex min-w-0 flex-col">
						<p className="text-[13.5px] leading-none font-medium">导入角色包</p>
						<p className="mt-2 text-[11.5px] leading-none text-quiet">
							character-forge/1 或 pet-pack-state/1
						</p>
					</div>
					<span className="ml-auto shrink-0 text-[11.5px] leading-none text-quiet">.zip</span>
				</div>
			</div>

			<p className="mt-auto max-w-[400px] text-[11.5px] leading-relaxed text-quiet">
				导入的包优先于内置的那只。包坏了不会留下半只——导入是原子的，失败就什么都不变。
			</p>
		</div>
	);
}
