export const frame = { width: 900, height: 560, title: "还没有角色" };

/**
 * 空态：左栏的空位由外壳负责（同一块舞台，只是里面没有角色）。
 *
 * 正常安装包里自带那只，所以这一屏只在"包坏了"或"自己跑起来的开发态"出现，
 * 它唯一要保证的是能自救：一个动作、一句话，不给第二个选择。
 */
export default function FirstRun() {
	return (
		<div className="flex h-full flex-col">
			<div className="flex items-center gap-2.5">
				<span className="size-[7px] shrink-0 rounded-full bg-tick" />
				<span className="text-[13px] leading-none font-medium text-muted">没有角色</span>
			</div>

			<h1 className="mt-4 font-display text-[26px] leading-tight font-semibold tracking-tight">
				桌面上还什么都没有
			</h1>

			<p className="mt-3 max-w-[330px] text-[13px] leading-relaxed text-muted">
				正常的安装包里会自带一只，不该看到这一屏。
				<br />
				如果你是自己跑起来的，先导入一个角色包试试。
			</p>

			<div className="t-press mt-7 flex h-[68px] w-full items-center justify-between rounded-card bg-panel px-5 hover:bg-line">
				<span className="flex items-center gap-3 whitespace-nowrap">
					<span className="icon-[lucide--file-archive] size-4 shrink-0 text-primary" />
					<span className="text-[13px] font-medium">导入角色包</span>
				</span>
				<span className="shrink-0 text-[11px] text-quiet">选一个 .zip</span>
			</div>

			<p className="mt-auto max-w-[400px] text-[11.5px] leading-relaxed text-quiet">
				包坏了也不会留下半只——导入是原子的，失败就什么都不变。
			</p>
		</div>
	);
}
