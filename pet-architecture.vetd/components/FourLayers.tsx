import type { ReactNode } from "react";

export function Band({
	no,
	en,
	name,
	status,
	claim,
	cols = 5,
	tone = "normal",
	children,
}: {
	no: string;
	en: string;
	name: string;
	status: string;
	claim: string;
	cols?: 3 | 5;
	tone?: "normal" | "ghost";
	children: ReactNode;
}) {
	const ghost = tone === "ghost";
	const grid = cols === 3 ? "grid-cols-3" : "grid-cols-5";
	return (
		<section
			className={`rounded-[12px] px-5 py-4 ${
				ghost ? "border border-dashed border-tick" : "bg-panel/70"
			}`}
		>
			<div className="flex items-start gap-6">
				<div className="w-[156px] shrink-0">
					<div className="font-mono text-[10px] tracking-[0.18em] text-primary">
						{no} / {en}
					</div>
					<div className="mt-1 font-display text-[22px] leading-tight font-semibold">{name}</div>
					<div
						className={`mt-2 inline-block rounded px-2 py-0.5 font-mono text-[9px] ${
							ghost ? "bg-tick/20 text-muted" : "bg-primary/10 text-primary"
						}`}
					>
						{status}
					</div>
				</div>
				<div className="min-w-0 flex-1">
					<div className="text-[12px] leading-relaxed text-muted">{claim}</div>
					<div className={`mt-3 grid ${grid} gap-2`}>{children}</div>
				</div>
			</div>
		</section>
	);
}

export function Mod({
	name,
	meta,
	note,
	accent = false,
	ghost = false,
}: {
	name: string;
	meta: string;
	note?: string;
	accent?: boolean;
	ghost?: boolean;
}) {
	const skin = ghost
		? "border border-dashed border-tick/70"
		: accent
			? "bg-primary/[0.08] ring-1 ring-primary/40"
			: "bg-surface-raised ring-1 ring-line";
	return (
		<div className={`rounded-[8px] px-2.5 py-2 ${skin}`}>
			<div className="font-mono text-[11px] font-medium">{name}</div>
			<div className="mt-1 font-mono text-[9px] text-quiet">{meta}</div>
			{note ? <div className="mt-1 text-[10px] leading-snug text-muted">{note}</div> : null}
		</div>
	);
}

export function LinkBand({ label, detail, ghost = false }: { label: string; detail: string; ghost?: boolean }) {
	return (
		<div className="flex items-center gap-3 px-6">
			<span className="font-mono text-[13px] leading-none text-primary/70">↑</span>
			<div
				className={`h-px flex-1 ${
					ghost
						? "bg-[repeating-linear-gradient(to_right,var(--color-tick)_0_6px,transparent_6px_12px)]"
						: "bg-line"
				}`}
			/>
			<span className="font-mono text-[10px] text-muted">{label}</span>
			<span className="font-mono text-[9px] text-quiet">{detail}</span>
		</div>
	);
}
