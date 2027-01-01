/** What every page opens with: its title, its sentence, and its own zoom. */
import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";
import { useIsMobile } from "@/hooks/use-mobile";
import { t } from "@/i18n";
import { thread, useThread } from "./engine";
import { dayMonth, stretch, weekday, weekdayShort, yearOf } from "./time";

const kept = new Map<string, number>();

/**
 * The day never changes with the page; how much time is in view does. A page
 * comes back at the zoom it was left at, and the strip travels there.
 */
export function usePage(name: string, span: { wide: number; phone: number }) {
	const phone = useIsMobile();
	const usual = phone ? span.phone : span.wide;
	useEffect(() => {
		const { len } = thread.snap;
		const open = len > 1 ? len / (thread.place * 0.86) : 0;
		thread.enter();
		thread.zoom(Math.max(kept.get(name) ?? usual, open), 240);
		return () => {
			kept.set(name, thread.targetSpan);
			// A row clicked away under the mouse never says it was left.
			thread.setHover(null);
		};
	}, [name, usual]);
}

/**
 * The words above the lanes change with the day, and the lanes must not move
 * when they do: the space they take only ever grows, to the longest said so
 * far at this width.
 */
function useSteady() {
	const box = useRef<HTMLDivElement>(null);
	const words = useRef<HTMLDivElement>(null);
	useLayoutEffect(() => {
		const outer = box.current;
		const inner = words.current;
		if (!outer || !inner) return;
		let width = 0;
		let most = 0;
		const keep = () => {
			const { width: w, height: h } = inner.getBoundingClientRect();
			if (Math.abs(w - width) > 1) most = 0;
			width = w;
			if (h <= most) return;
			most = h;
			outer.style.setProperty("--b-said", `${h}px`);
		};
		keep();
		const seen = new ResizeObserver(keep);
		seen.observe(inner);
		return () => seen.disconnect();
	}, []);
	return { box, words };
}

export function Entry({
	over,
	title,
	children,
	margin,
	className = "",
}: {
	/** A quiet line above the title. */
	over?: ReactNode;
	title: ReactNode;
	children?: ReactNode;
	/** The margin column: notes on a wide screen, below on a phone. */
	margin?: ReactNode;
	className?: string;
}) {
	const { box, words } = useSteady();
	return (
		<div className={`b-entry ${className}`}>
			<div className="b-entry-main">
				{over && <p className="b-over">{over}</p>}
				<h1>{title}</h1>
				<div ref={box} className={children ? "b-prose" : undefined}>
					<div ref={words}>{children}</div>
				</div>
			</div>
			{margin && <aside className="b-margin">{margin}</aside>}
		</div>
	);
}

/** The date under the stem, or the stretch, as a title. */
export function DateTitle() {
	const { day, from, len, today } = useThread();
	if (len > 1) return <span className="b-one-line">{stretch(from, day)}</span>;
	const parts = {
		weekday: weekday(day),
		weekdayShort: weekdayShort(day),
		date: dayMonth(day),
		long: (words: ReactNode) => <span className="b-not-phone">{words}</span>,
		short: (words: ReactNode) => <span className="b-phone">{words}</span>,
	};
	return (
		<span className="b-one-line">
			{yearOf(day) === yearOf(today)
				? t.rich("design.dayTitle", parts)
				: t.rich("design.dayTitleYear", {
						...parts,
						year: String(yearOf(day)),
						quiet: (words) => <span className="b-year">{words}</span>,
					})}
		</span>
	);
}

export function agoWords(day: number, today: number) {
	const n = today - day;
	if (n === 0) return t("common.today");
	if (n === 1) return t("common.yesterday");
	if (n < 60) return t("design.ago.days", { n });
	if (n < 700) return t("design.ago.months", { n: Math.round(n / 30.4) });
	return t("design.ago.years", { n: Number((n / 365.25).toFixed(1)) });
}
