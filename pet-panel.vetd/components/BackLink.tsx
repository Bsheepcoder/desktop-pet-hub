import { Link } from "react-router";

/**
 * 返回上一层的链接。三屏都长这样，只换去向和文案——
 * 所以它只定义一次，改样式不用三个文件里各改一遍。
 */
export function BackLink({ to, label }: { to: string; label: string }) {
	return (
		<Link
			to={to}
			className="t-press flex items-center gap-1.5 text-[12px] text-muted hover:text-surface-foreground"
		>
			<span className="icon-[lucide--chevron-left] size-3.5" />
			{label}
		</Link>
	);
}
