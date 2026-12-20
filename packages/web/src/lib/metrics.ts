import { useQueries } from "@tanstack/react-query";
import { format, parseISO, subDays } from "date-fns";
import {
	Activity,
	BatteryMedium,
	Flame,
	Footprints,
	Gauge,
	Heart,
	HeartPulse,
	LineChart,
	type LucideIcon,
	Moon,
	PersonStanding,
} from "lucide-react";
import {
	type DataType,
	type TrendPoint,
	trendsOptions,
} from "@/api/trends.query";
import { PersonArmsSpread, PersonRunning } from "@/components/area-icons";

/** A value shown next to the main one: Withings' muscle and fat cells. */
type Also = { entity: string; label: string; format: (v: number) => string };

export type Metric = {
	title: string;
	/** What the detail page's main chart is of, when it isn't the title. */
	label?: string;
	icon: LucideIcon;
	/** Heart metrics in rose, the rest in tillia's purple, as Withings does. */
	tone: "heart" | "body";
	/** The trend the card's number, sparkline and the detail chart follow. */
	entity: string;
	/** The API's units aren't reliable for Withings types, so they live here. */
	unit: string;
	format: (v: number) => string;
	/** A second line drawn with the first: blood pressure's diastolic. */
	pair?: string;
	/** The two lines' names; blood pressure's Systolic and Diastolic if not. */
	pairLabels?: [string, string];
	/** Parts stacked into the number, bottom then top, as Garmin draws
	 *  calories: resting under active. */
	stack?: { entities: [string, string]; labels: [string, string] };
	/** A band drawn behind the line: HRV's balanced range. */
	band?: [low: string, high: string];
	/** Days in a trailing average drawn over the line, dashed. */
	rolling?: number;
	also?: Also[];
	/** All data's area colour: stands in for --primary on its card and chart. */
	color?: string;
};

const fixed = (digits: number) => (v: number) => v.toFixed(digits);

const hours = (v: number) => {
	const minutes = Math.round(v * 60);
	return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
};

// In the order they appear within a section.
export const metrics = {
	sleep: {
		title: "Sleep",
		label: "Sleep score",
		icon: Moon,
		tone: "body",
		entity: "sleep_score",
		unit: "",
		format: fixed(0),
		also: [{ entity: "sleep_total_hours", label: "Duration", format: hours }],
	},
	hrv: {
		title: "Heart Rate Variability",
		label: "Nightly average",
		icon: Activity,
		tone: "heart",
		entity: "hrv_last_night_avg",
		unit: "ms",
		format: fixed(0),
		band: ["hrv_balanced_low", "hrv_balanced_upper"],
		rolling: 7,
	},
	"resting-heart-rate": {
		title: "Resting Heart Rate",
		icon: HeartPulse,
		tone: "heart",
		entity: "resting_heart_rate",
		unit: "bpm",
		format: fixed(0),
	},
	"body-composition": {
		title: "Body Composition",
		label: "Weight",
		icon: PersonStanding,
		tone: "body",
		entity: "weight",
		unit: "kg",
		format: fixed(1),
		also: [
			{
				entity: "muscle_mass_pct",
				label: "Muscle",
				format: (v) => `${v.toFixed(1)}%`,
			},
			{
				entity: "fat_ratio_pct",
				label: "Fat",
				format: (v) => `${v.toFixed(1)}%`,
			},
		],
	},
	"nerve-health": {
		title: "Nerve Health",
		icon: Footprints,
		tone: "body",
		entity: "nerve_health_score_feet",
		unit: "",
		format: fixed(0),
	},
	"vascular-age": {
		title: "Vascular Age",
		icon: Heart,
		tone: "heart",
		entity: "vascular_age",
		unit: "years",
		format: fixed(0),
	},
	"pulse-wave-velocity": {
		title: "Pulse Wave Velocity",
		icon: Gauge,
		tone: "heart",
		entity: "pulse_wave_velocity",
		unit: "m/s",
		format: fixed(1),
	},
	"blood-pressure": {
		title: "Blood Pressure",
		label: "Systolic / diastolic",
		icon: Heart,
		tone: "heart",
		entity: "systolic_bp",
		pair: "diastolic_bp",
		unit: "mmHg",
		format: fixed(0),
	},
} satisfies Record<string, Metric>;

/** All data's areas, whatever the source, each type in its place in order.
 *  A type not listed lands in Other, so nothing stored is ever hidden. */
export const dataAreas: {
	title: string;
	icon: LucideIcon;
	/** Tailwind's 500 shade of the area's hue. */
	color: string;
	types: string[];
}[] = [
	{
		title: "Sleep",
		icon: Moon,
		color: "oklch(0.585 0.233 277.117)",
		types: [
			"sleep_score",
			"sleep_total_hours",
			"sleep_deep_hours",
			"sleep_light_hours",
			"sleep_rem_hours",
			"sleep_awake_hours",
			"sleep_efficiency",
			"sleep_respiration_avg",
			"sleep_spo2_avg",
		],
	},
	{
		title: "Heart",
		icon: Heart,
		color: "oklch(0.645 0.246 16.439)",
		types: [
			"resting_heart_rate",
			"heart_rate",
			"heart_rate_min",
			"heart_rate_avg",
			"heart_rate_max",
			"hrv_last_night_avg",
			"hrv_weekly_avg",
			"systolic_bp",
			"diastolic_bp",
			"pulse_wave_velocity",
			"vascular_age",
		],
	},
	{
		title: "Activity",
		icon: Flame,
		color: "oklch(0.705 0.213 47.604)",
		types: [
			"steps",
			"calories_total",
			"intensity_minutes_moderate",
			"intensity_minutes_vigorous",
		],
	},
	{
		title: "Running",
		icon: PersonRunning,
		color: "oklch(0.696 0.17 162.48)",
		types: [
			"vo2_max",
			"run_pace",
			"run_grade_adjusted_pace",
			"run_heart_rate",
			"run_cadence",
			"run_stride_length",
			"run_vertical_oscillation",
			"run_vertical_ratio",
			"run_ground_contact_time",
			"run_power",
		],
	},
	{
		// WHOOP's own scores, and the skin temperature its exports carry.
		title: "Recovery",
		icon: BatteryMedium,
		color: "oklch(0.704 0.14 182.503)",
		types: ["recovery_score", "strain", "skin_temp", "skin_temp_deviation"],
	},
	{
		title: "Stress",
		icon: HeartPulse,
		color: "oklch(0.667 0.295 322.15)",
		types: [
			"stress_avg",
			"body_battery_highest",
			"body_battery_charged",
			"body_battery_drained",
		],
	},
	{
		title: "Body",
		icon: PersonArmsSpread,
		color: "oklch(0.685 0.169 237.323)",
		types: [
			"weight",
			"fat_ratio_pct",
			"fat_mass_weight",
			"fat_free_mass",
			"muscle_mass_pct",
			"muscle_mass",
			"bone_mass_pct",
			"bone_mass",
			"visceral_fat",
			"nerve_health_score_feet",
			"height",
		],
	},
];

/** Never a card of their own: Garmin's reference thresholds (the balanced
 *  range is HRV's band instead), the lower half of a pair (diastolic,
 *  Body Battery's lowest), drawn with the upper, and a stack's parts
 *  (calories' resting and active), drawn in its bars. */
export const referenceTypes = new Set([
	"hrv_balanced_low",
	"hrv_balanced_upper",
	"hrv_low_upper",
	"hrv_marker_value",
	"diastolic_bp",
	"body_battery_lowest",
	"calories_active",
	"calories_resting",
]);

/** A stored type as it is, for All data: its own name and unit, one line.
 *  `stored`: every type the member has, to leave out parts they lack. */
export function rawMetric(t: DataType, stored: DataType[] = []): Metric {
	const hourly = t.unit === "hours";
	const area = dataAreas.find((a) => a.types.includes(t.type));
	return {
		title: t.label,
		icon: area?.icon ?? LineChart,
		color: area?.color,
		tone: /heart|hrv|blood|bp|pulse|vascular|spo2|respiration/.test(t.type)
			? "heart"
			: "body",
		entity: t.type,
		// Activity's flame is calories'.
		...(t.type === "steps" && { icon: Footprints }),
		...(t.type === "hrv_last_night_avg" && {
			band: ["hrv_balanced_low", "hrv_balanced_upper"] as [string, string],
		}),
		// Blood pressure is one reading, two numbers: systolic carries diastolic.
		...(t.type === "systolic_bp" && {
			title: "Blood Pressure",
			pair: "diastolic_bp",
		}),
		// Garmin's split; WHOOP's total comes without one.
		...(t.type === "calories_total" &&
			stored.some((s) => s.type === "calories_resting") && {
				stack: {
					entities: ["calories_resting", "calories_active"] as [string, string],
					labels: ["Resting", "Active"] as [string, string],
				},
			}),
		// Garmin's week view: each day's range, highest over lowest.
		...(t.type === "body_battery_highest" && {
			title: "Body Battery",
			pair: "body_battery_lowest",
			pairLabels: ["Highest", "Lowest"] as [string, string],
		}),
		unit: hourly || t.unit === "score" ? "" : (t.unit ?? ""),
		format: hourly
			? hours
			: t.unit === "/km"
				? (v) =>
						`${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, "0")}`
				: // Big numbers whole ("7,128 steps"), small ones to a tenth.
					(v) =>
						Math.abs(v) >= 100 || Number.isInteger(v)
							? Math.round(v).toLocaleString("en-GB")
							: v.toFixed(1),
	};
}

export type MetricKey = keyof typeof metrics;
export const metricKeys = Object.keys(metrics) as MetricKey[];

export const toneClass = {
	heart: "text-rose-500",
	body: "text-primary",
} satisfies Record<Metric["tone"], string>;

export type Reading = { date: Date; value: number };

/** The days that have a value, oldest first. Trends come one row per day. */
export function readings(trend: TrendPoint[] | undefined): Reading[] {
	return (trend ?? [])
		.filter((t) => t.value != null)
		.map((t) => ({ date: parseISO(t.date), value: t.value }));
}

/**
 * A year of every metric's readings by entity, the bands and pairs included.
 * Home, the score row and the area pages share it (and its cache).
 */
export function useReadings() {
	const today = new Date();
	const startDate = format(subDays(today, 365), "yyyy-MM-dd");
	const endDate = format(today, "yyyy-MM-dd");
	const entities = [
		...new Set(
			metricKeys.flatMap((key) => {
				const m: Metric = metrics[key];
				return [
					m.entity,
					m.pair,
					...(m.band ?? []),
					...(m.also ?? []).map((a) => a.entity),
				];
			}),
		),
	].filter((e): e is string => e != null);
	const results = useQueries({
		queries: entities.map((e) => trendsOptions(e, startDate, endDate)),
	});
	return {
		isPending: results.some((r) => r.isPending),
		byEntity: new Map(entities.map((e, i) => [e, readings(results[i]?.data)])),
	};
}

/** Withings' areas: a card in the score row opens one, listing its metrics. */
export const areas = {
	heart: {
		title: "Heart",
		tone: "heart",
		icon: Heart,
		metrics: [
			"resting-heart-rate",
			"hrv",
			"vascular-age",
			"pulse-wave-velocity",
			"blood-pressure",
		],
	},
	body: {
		title: "Body",
		tone: "body",
		icon: PersonStanding,
		metrics: ["body-composition", "nerve-health"],
	},
} satisfies Record<
	string,
	{
		title: string;
		tone: Metric["tone"];
		icon: LucideIcon;
		metrics: MetricKey[];
	}
>;

export type AreaKey = keyof typeof areas;
