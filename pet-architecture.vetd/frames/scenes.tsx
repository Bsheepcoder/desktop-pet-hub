export const frame = { width: 1600, height: 820, title: "场景动作 · 当前角色" };

import dafiyu from "../assets/dafiyu.png";
import { SceneCard, Slot, Rule } from "../components/Scenes";

export default function Scenes() {
	return (
		<div className="flex h-full flex-col bg-surface px-14 py-9 text-surface-foreground">
			<header className="flex items-start justify-between">
				<div>
					<div className="font-mono text-[10px] tracking-[0.18em] text-quiet">
						ROUTER · SCENE ACTIONS · 当前角色
					</div>
					<h1 className="mt-2 font-display text-[36px] leading-tight font-semibold tracking-tight">
						场景动作
					</h1>
					<p className="mt-1.5 max-w-[640px] text-[12px] leading-relaxed text-muted">
						一个场景能挂多段动作，运行时从中挑一段播；四个基础场景随包必备，缺了就用回落链兜底。
					</p>
				</div>
				<div className="flex items-center gap-3 rounded-[12px] bg-panel/70 px-4 py-2.5">
					<img src={dafiyu} alt="大肥鱼" className="h-12 w-auto" />
					<div>
						<div className="font-display text-[16px] font-semibold">大肥鱼</div>
						<div className="mt-0.5 font-mono text-[9px] text-quiet">
							内置 · pet-pack-state/1 · 4 场景 4 动作
						</div>
					</div>
				</div>
			</header>

			<div className="mt-6 grid grid-cols-[1fr_370px] gap-8">
				{/* 左：四个必备场景 */}
				<div className="flex min-h-0 flex-col">
					<div className="mb-3 flex items-baseline justify-between">
						<span className="font-mono text-[10px] tracking-[0.16em] text-primary">
							基础场景 · 导入包必备 4 项
						</span>
						<span className="font-mono text-[9px] text-quiet">包 key → core 组 → 统一状态</span>
					</div>
					<div className="grid grid-cols-2 auto-rows-min content-start gap-3">
						<SceneCard
							index="01"
							zh="等待"
							keyName="idle"
							core="idle"
							state="idle"
							actions={[{ name: "东张西望", key: "act_7edad9f…", loop: true }]}
						/>
						<SceneCard
							index="02"
							zh="工作"
							keyName="working"
							core="work"
							state="working"
							fallback="work → think → idle"
							actions={[]}
							note="内置包此组为空；导入带 working 的包即可补上，不改代码"
						/>
						<SceneCard
							index="03"
							zh="休眠"
							keyName="resting"
							core="rest"
							state="paused"
							actions={[{ name: "抱腿坐着打盹", key: "act_8b21cf…", loop: true }]}
						/>
						<SceneCard
							index="04"
							zh="反馈"
							keyName="feedback"
							core="alert"
							state="waiting"
							actions={[
								{ name: "放大镜", key: "act_56dacc…", loop: true },
								{ name: "跳跳举手", key: "act_617447…", loop: true },
							]}
							note="同场景挂 2 段：运行时随机择一，同状态不重播"
						/>
					</div>
				</div>

				{/* 右：规则 + 预留窗口 */}
				<aside className="flex min-h-0 flex-col gap-5 border-l border-line pl-7">
					<div>
						<div className="font-mono text-[9px] tracking-[0.16em] text-quiet">HOW IT WORKS</div>
						<h2 className="mt-1.5 font-display text-[18px] font-semibold">场景怎么变成动作</h2>
						<div className="mt-3 flex flex-col gap-3">
							<Rule n="1" title="包里按场景分目录" body="states.json 的四个 key 就是四个基础场景，每个下面是它的场景动作。" />
							<Rule n="2" title="同场景可挂多段" body="运行时从该场景的动作里挑一段；重复状态会保留手上这段，不会变幻灯片。" />
							<Rule n="3" title="组名是数据，不是类型" body="加动作、换素材只改包；core 只认组名，不知道具体文件名。" />
							<Rule n="4" title="缺动作走回落" body="工作场景为空 → work 回落 think → 再落 idle；包缺 idle 则冻结首帧。" />
						</div>
					</div>

					<div className="border-t border-line pt-4">
						<div className="font-mono text-[9px] tracking-[0.16em] text-quiet">
							更多场景 · 预留窗口
						</div>
						<div className="mt-2.5 flex flex-col gap-2">
							<Slot
								name="Agent 创建场景"
								badge="二阶段"
								detail="Agent 按上下文新建场景并投事件；入口留在 state-host.apply()，渲染层不用动。"
							/>
							<Slot
								name="手动创建场景"
								badge="待开放"
								detail="用户自建场景名，但必须导入对应视频才生效——没有素材的场景不会被路由选中。"
							/>
						</div>
					</div>
				</aside>
			</div>

			<footer className="mt-4 flex items-baseline justify-between border-t border-line pt-3">
				<span className="font-mono text-[10px] tracking-[0.08em] text-quiet">
					基础四场景：等待 idle · 工作 working · 休眠 resting · 反馈 feedback · 缺一不可导入
				</span>
				<span className="font-mono text-[10px] tracking-[0.08em] text-quiet">
					真实数据来自 dafiyu/states.json · 2026-12-04
				</span>
			</footer>
		</div>
	);
}
