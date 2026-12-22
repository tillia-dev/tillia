import type { ActivityKind } from "./types";

/**
 * Garmin's type keys, mapped onto the sports the app renders. Variants
 * (treadmill or virtual runs, indoor or gravel rides, pool or open-water
 * swims) are rendered as their sport. Garmin publishes no list of its keys,
 * so these come from unofficial ones: anything not listed here is "other",
 * never dropped (see kindOf).
 */
export const KIND_BY_TYPE_KEY: Record<string, ActivityKind> = {
	running: "running",
	treadmill_running: "running",
	indoor_running: "running",
	virtual_run: "running",
	track_running: "running",
	street_running: "running",
	ultra_run: "running",
	obstacle_run: "running",
	trail_running: "trail_running",
	cycling: "cycling",
	road_biking: "cycling",
	mountain_biking: "cycling",
	gravel_cycling: "cycling",
	indoor_cycling: "cycling",
	virtual_ride: "cycling",
	cyclocross: "cycling",
	downhill_biking: "cycling",
	recumbent_cycling: "cycling",
	track_cycling: "cycling",
	bmx: "cycling",
	e_bike_fitness: "cycling",
	e_bike_mountain: "cycling",
	enduro_mtb: "cycling",
	e_enduro_mtb: "cycling",
	hand_cycling: "cycling",
	indoor_hand_cycling: "cycling",
	swimming: "swimming",
	lap_swimming: "swimming",
	open_water_swimming: "swimming",
	walking: "walking",
	casual_walking: "walking",
	speed_walking: "walking",
	indoor_walking: "walking",
	hiking: "walking",
	rucking: "walking",
	strength_training: "strength_training",
};

/** The sport a Garmin type key counts as. */
export function kindOf(typeKey: string): ActivityKind {
	// hasOwn: a key like "constructor" must not find Object's own members.
	const kind = Object.hasOwn(KIND_BY_TYPE_KEY, typeKey)
		? KIND_BY_TYPE_KEY[typeKey]
		: undefined;
	return kind ?? "other";
}

export const garminTypes = {
	sleep_score: {
		name: "Sleep Score",
		key: "sleep_score",
		unit: "score",
	},
	sleep_quality: {
		name: "Sleep Quality",
		key: "sleep_quality",
		unit: "rating",
	},
	sleep_total_hours: {
		name: "Total Sleep Hours",
		key: "sleep_total_hours",
		unit: "hours",
	},
	sleep_deep_hours: {
		name: "Deep Sleep Hours",
		key: "sleep_deep_hours",
		unit: "hours",
	},
	sleep_light_hours: {
		name: "Light Sleep Hours",
		key: "sleep_light_hours",
		unit: "hours",
	},
	sleep_rem_hours: {
		name: "REM Sleep Hours",
		key: "sleep_rem_hours",
		unit: "hours",
	},
	sleep_awake_hours: {
		name: "Awake Hours",
		key: "sleep_awake_hours",
		unit: "hours",
	},
	resting_heart_rate: {
		name: "Resting Heart Rate",
		key: "resting_heart_rate",
		unit: "bpm",
	},
	heart_rate_max: {
		name: "Max Heart Rate",
		key: "heart_rate_max",
		unit: "bpm",
	},
	heart_rate_min: {
		name: "Min Heart Rate",
		key: "heart_rate_min",
		unit: "bpm",
	},
	heart_rate_avg: {
		name: "Average Heart Rate",
		key: "heart_rate_avg",
		unit: "bpm",
	},
	heart_rate: {
		name: "Heart Rate",
		key: "heart_rate",
		unit: "bpm",
	},
	hrv_weekly_avg: {
		name: "HRV Weekly Average",
		key: "hrv_weekly_avg",
		unit: "ms",
	},
	hrv_last_night_avg: {
		name: "HRV Last Night Average",
		key: "hrv_last_night_avg",
		unit: "ms",
	},
	hrv_low_upper: {
		name: "HRV Low Upper",
		key: "hrv_low_upper",
		unit: "ms",
	},
	hrv_balanced_low: {
		name: "HRV Balanced Low",
		key: "hrv_balanced_low",
		unit: "ms",
	},
	hrv_balanced_upper: {
		name: "HRV Balanced Upper",
		key: "hrv_balanced_upper",
		unit: "ms",
	},
	hrv_marker_value: {
		name: "HRV Marker Value",
		key: "hrv_marker_value",
		unit: "ms",
	},
	sleep_respiration_avg: {
		name: "Sleep Respiration",
		key: "sleep_respiration_avg",
		unit: "brpm",
	},
	sleep_spo2_avg: {
		name: "Sleep SpO2",
		key: "sleep_spo2_avg",
		unit: "%",
	},
	stress_avg: {
		name: "Average Stress",
		key: "stress_avg",
		unit: "score",
	},
	body_battery_charged: {
		name: "Body Battery Charged",
		key: "body_battery_charged",
		unit: "score",
	},
	body_battery_drained: {
		name: "Body Battery Drained",
		key: "body_battery_drained",
		unit: "score",
	},
	body_battery_highest: {
		name: "Body Battery Highest",
		key: "body_battery_highest",
		unit: "score",
	},
	body_battery_lowest: {
		name: "Body Battery Lowest",
		key: "body_battery_lowest",
		unit: "score",
	},
	calories_total: {
		name: "Calories",
		key: "calories_total",
		unit: "kcal",
	},
	calories_active: {
		name: "Active Calories",
		key: "calories_active",
		unit: "kcal",
	},
	calories_resting: {
		name: "Resting Calories",
		key: "calories_resting",
		unit: "kcal",
	},
	steps: {
		name: "Steps",
		key: "steps",
		unit: "steps",
	},
	// Kept apart: Garmin's headline total counts a vigorous minute twice.
	intensity_minutes_moderate: {
		name: "Moderate Intensity Minutes",
		key: "intensity_minutes_moderate",
		unit: "min",
	},
	intensity_minutes_vigorous: {
		name: "Vigorous Intensity Minutes",
		key: "intensity_minutes_vigorous",
		unit: "min",
	},
} as const;

export const garminKeys: (keyof typeof garminTypes)[] = [
	"sleep_score",
	"sleep_quality",
	"sleep_total_hours",
	"sleep_deep_hours",
	"sleep_light_hours",
	"sleep_rem_hours",
	"sleep_awake_hours",
	"resting_heart_rate",
	"heart_rate_max",
	"heart_rate_min",
	"heart_rate_avg",
	"heart_rate",
	"hrv_weekly_avg",
	"hrv_last_night_avg",
	"sleep_respiration_avg",
	"sleep_spo2_avg",
	"stress_avg",
	"body_battery_charged",
	"body_battery_drained",
	"body_battery_highest",
	"body_battery_lowest",
	"calories_total",
	"calories_active",
	"calories_resting",
	"steps",
	"intensity_minutes_moderate",
	"intensity_minutes_vigorous",
] as const;
