import { Outlet, useLocation } from "react-router";

import { FishPortrait } from "../components/Portrait";
import { Stage } from "../components/Stage";

/**
 * 外壳：一块固定的左栏 + 一条会换的右栏。
 *
 * 三条规则落在这里，而不是散在各个屏里：
 *  1. **左栏常驻**。所有面板、所有二级屏，左边都是同一块舞台、同一只角色。
 *     它是这个产品的"脸"，切页面不该让脸消失。
 *  2. **左栏只有角色**。不放名字、不放状态、不放入口——任何文字都会把
 *     那块有纵深的舞台压回一张卡片。
 *  3. **只有特定功能能离开主面板**：角色库、设置、插件、调试。其余全部
 *     留在主面板的右栏里，不再多开一层。
 *
 * `.light` 是 theme.css 里的一组同名变量覆盖——挂在整棵树上，各屏的
 * className 一个字都不用改。演示用的亮色屏就是靠这一行切换的。
 */
export default function Layout() {
	const { pathname } = useLocation();
	const light = pathname === "/index-light";
	const empty = pathname === "/first-run";

	return (
		<div
			className={`t-theme flex h-full gap-9 bg-surface px-8 py-7 text-surface-foreground ${
				light ? "light" : ""
			}`}
		>
			<div className="w-[340px] shrink-0">
				{empty ? (
					/*
					 * 空态不用舞台：那里没有角色，就不该画一个"等灯打亮的空景"——
					 * 一块带光、带影的椭圆很容易被读成"一张图没加载出来"。
					 * 虚线的占位框 + 两个字，才是它真正的意思。
					 */
					<div className="flex h-full flex-col items-center justify-center rounded-[18px] border border-dashed border-line">
						<span className="icon-[lucide--paw-print] size-7 text-tick" />
						<p className="mt-4 text-[12.5px] leading-none font-medium text-muted">空位</p>
						<p className="mt-2 text-[11.5px] leading-none text-quiet">等待一个角色包</p>
					</div>
				) : (
					<Stage>
						<FishPortrait size={248} />
					</Stage>
				)}
			</div>

			<div className="flex min-w-0 flex-1 flex-col">
				<Outlet />
			</div>
		</div>
	);
}
