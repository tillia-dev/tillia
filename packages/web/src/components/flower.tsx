/**
 * The landing page's flower: petals in `currentColor` around a daisy eye.
 * `filled` leaves the petals after it a trace, to count steps.
 */
export function Flower({
	petals = 8,
	filled = petals,
	className,
}: {
	petals?: 5 | 6 | 8;
	filled?: number;
	className?: string;
}) {
	return (
		<svg aria-hidden="true" viewBox="-32 -32 64 64" className={className}>
			{Array.from({ length: petals }, (_, i) => (
				<ellipse
					key={i}
					cy={-17}
					rx={{ 5: 9.5, 6: 8.5, 8: 7.5 }[petals]}
					ry={13}
					transform={`rotate(${(i * 360) / petals})`}
					fill="currentColor"
					opacity={i < filled ? 1 : 0.3}
				/>
			))}
			<circle r={8.5} className="fill-daisy" />
		</svg>
	);
}
