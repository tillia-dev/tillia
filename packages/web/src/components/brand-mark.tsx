import { useId } from "react";

const EYE =
	"M-34 0L-17.9-16.1A25.35 25.35 0 0 1 17.9-16.1L34 0 17.9 16.1A25.35 25.35 0 0 1-17.9 16.1Z";
const LEAVES =
	"M-64 0-83.8-18.1A24.6 24.6 0 1 0-83.8 18.1ZM64 0 83.8-18.1A24.6 24.6 0 1 1 83.8 18.1Z";
const ARM =
	"M-25-97Q-25-105.5-19-111.5L0-130.5 19-111.5Q25-105.5 25-97V97Q25 105.5 19 111.5L0 130.5-19 111.5Q-25 105.5-25 97Z";

/**
 * Tillia's mark: a star of arms around an eye, with a leaf either side. The
 * eye is cut out of the star, so it sits on any background. `mono` draws it
 * in `currentColor`, for a tile in the theme's colours.
 */
export function BrandMark({
	className,
	mono = false,
}: {
	className?: string;
	mono?: boolean;
}) {
	// The cut-out is a mask, and its id must be unique on a page that shows
	// the mark more than once.
	const mask = useId();
	const star = mono ? "currentColor" : "#1c2f20";
	const leaf = mono ? "currentColor" : "#35553c";
	return (
		<svg aria-hidden="true" viewBox="-132 -132 264 264" className={className}>
			<mask id={mask}>
				<rect x="-140" y="-140" width="280" height="280" fill="#fff" />
				<path d={EYE} stroke="#000" strokeWidth="41" />
			</mask>
			<g fill={star} mask={`url(#${mask})`}>
				<path d={ARM} />
				<rect
					x="-25"
					y="-120"
					width="50"
					height="240"
					rx="10"
					transform="rotate(45)"
				/>
				<rect
					x="-25"
					y="-120"
					width="50"
					height="240"
					rx="10"
					transform="rotate(-45)"
				/>
			</g>
			<path fill={leaf} d={LEAVES} />
			<path fill={leaf} d={EYE} />
		</svg>
	);
}

/**
 * The full-colour mark in light mode; in dark mode its dark ink would vanish,
 * so it's drawn in `currentColor` there.
 */
export function BrandMarkAdaptive({ className }: { className?: string }) {
	return (
		<>
			<BrandMark className={`${className ?? ""} dark:hidden`} />
			<BrandMark className={`${className ?? ""} hidden dark:block`} mono />
		</>
	);
}
