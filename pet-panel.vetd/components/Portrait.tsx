import { DAFIYU, DERDER } from "./portraits";

/**
 * 两种母图，两种处理——因为素材本身不一样。
 *
 * 大肥鱼是抠出来的透明 cutout：不给框、不裁圆角，让她直接站在舞台里，
 * 脚下一玫接触影——这是“她在这个平面上”的唯一证据，比任何边框都有用。
 * DerDer 的母图是深蓝底不透明方图，只能当一张圆角相片。
 */
export function FishPortrait({ size = 236 }: { size?: number }) {
	return (
		<div className="relative shrink-0" style={{ width: size, height: size }}>
			<img
				src={DAFIYU}
				alt="大肥鱼"
				className="relative size-full object-contain"
				style={{ objectPosition: "50% 50%" }}
			/>
			{/* 两层接触影：贴在脚底的紧影 + 向外散开的环境遮罩。
			    光源在左上方，所以影子略向右偏一点。 */}
			<div className="contact-soft pointer-events-none absolute bottom-[-1%] left-[50%] h-[16px] w-[64%] -translate-x-1/2 rounded-[50%]" />
			<div className="contact pointer-events-none absolute bottom-[1%] left-[54%] h-[8px] w-[46%] -translate-x-1/2 rounded-[50%]" />
		</div>
	);
}

/** 角色库里的小瓦片：大肥鱼用 cutout，DerDer 用圆角相片。 */
export function CharacterTile({
	kind,
	size = 76,
}: {
	kind: "fish" | "derder";
	size?: number;
}) {
	if (kind === "fish") {
		return (
			<div className="relative shrink-0" style={{ width: size, height: size }}>
				<img src={DAFIYU} alt="" className="size-full object-contain" />
			</div>
		);
	}
	return (
		<div
			className="shrink-0 overflow-hidden rounded-[14px]"
			style={{ width: size, height: size }}
		>
			<img
				src={DERDER}
				alt=""
				className="size-full object-cover"
				style={{ objectPosition: "50% 42%" }}
			/>
		</div>
	);
}
