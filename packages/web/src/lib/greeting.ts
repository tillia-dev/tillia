/** Home's title: the time of day, and the member's name once they've given one. */
export function greeting(name: string | null | undefined, hour: number) {
	const part =
		hour >= 5 && hour < 12
			? "morning"
			: hour >= 12 && hour < 18
				? "afternoon"
				: "evening";
	const trimmed = name?.trim();
	return trimmed ? `Good ${part}, ${trimmed}` : `Good ${part}`;
}
