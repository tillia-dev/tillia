/**
 * The observation types only WHOOP brings. What WHOOP shares with Garmin
 * (resting heart rate, HRV, sleep stages, SpO2, respiration, calories) is
 * stored under Garmin's keys, with source `whoop`, so one chart holds both.
 */
export const whoopTypes = {
	recovery_score: {
		name: "Recovery",
		key: "recovery_score",
		unit: "%",
	},
	// WHOOP's 0–21 scale; "score" keeps the unit off the number, as for
	// Garmin's scores.
	strain: {
		name: "Day Strain",
		key: "strain",
		unit: "score",
	},
	// WHOOP's own export gives the absolute reading...
	skin_temp: {
		name: "Skin Temperature",
		key: "skin_temp",
		unit: "°C",
	},
	// ...and NOOP's gives its deviation from the wearer's baseline, under the
	// same column: kept apart, since one is ~34 and the other ~0.
	skin_temp_deviation: {
		name: "Skin Temperature Deviation",
		key: "skin_temp_deviation",
		unit: "°C",
	},
	sleep_efficiency: {
		name: "Sleep Efficiency",
		key: "sleep_efficiency",
		unit: "%",
	},
} as const;

export const whoopKeys = [
	"recovery_score",
	"strain",
	"skin_temp",
	"skin_temp_deviation",
	"sleep_efficiency",
] as const satisfies readonly (keyof typeof whoopTypes)[];
