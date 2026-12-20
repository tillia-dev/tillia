/** The landing page's four-tile mark, in its greens. */
export function BrandMark({ className }: { className?: string }) {
	return (
		<svg aria-hidden="true" viewBox="0 0 28 28" className={className}>
			<rect x="1" y="1" width="12" height="12" rx="3" fill="#15301f" />
			<rect x="15" y="1" width="12" height="12" rx="3" fill="#2d5a3c" />
			<rect x="1" y="15" width="12" height="12" rx="3" fill="#2d5a3c" />
			<rect x="15" y="15" width="12" height="12" rx="6" fill="#15301f" />
		</svg>
	);
}
