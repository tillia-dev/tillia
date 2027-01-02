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
import { type Messages, t } from "@/i18n";
import { formatHours, formatNumber } from "@/i18n/format";

/** A value shown next to the main one: Withings' muscle and fat cells. */
type Also = { entity: string; label: string; format: (v: number) => string };

export type Metric = {
	title: string;
	/** What the detail page's main chart is of, when it isn't the title. */
	label?: string;
	/** What the average of that is called, when `label` doesn't say. */
	averageLabel?: string;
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
	/** The two lines' names, as said after their numbers ("94 highest"); blood
	 *  pressure's Systolic and Diastolic if not. */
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

const fixed = (digits: number) => (v: number) => formatNumber(v, digits);
const percent = (v: number) => t("metrics.percent", { v: formatNumber(v, 1) });

// In the order they appear within a section.
export const metrics = {
	sleep: {
		get title() {
			return t("metrics.names.sleep");
		},
		get label() {
			return t("metrics.labels.sleepScore");
		},
		icon: Moon,
		tone: "body",
		entity: "sleep_score",
		unit: "",
		format: fixed(0),
		also: [
			{
				entity: "sleep_total_hours",
				get label() {
					return t("metrics.labels.duration");
				},
				format: formatHours,
			},
		],
	},
	hrv: {
		get title() {
			return t("metrics.names.hrv");
		},
		get label() {
			return t("metrics.labels.nightlyAverage");
		},
		icon: Activity,
		tone: "heart",
		entity: "hrv_last_night_avg",
		unit: "ms",
		format: fixed(0),
		band: ["hrv_balanced_low", "hrv_balanced_upper"],
		rolling: 7,
	},
	"resting-heart-rate": {
		get title() {
			return t("metrics.names.restingHeartRate");
		},
		icon: HeartPulse,
		tone: "heart",
		entity: "resting_heart_rate",
		unit: "bpm",
		format: fixed(0),
	},
	"body-composition": {
		get title() {
			return t("metrics.names.bodyComposition");
		},
		get label() {
			return t("metrics.labels.weight");
		},
		icon: PersonStanding,
		tone: "body",
		entity: "weight",
		unit: "kg",
		format: fixed(1),
		also: [
			{
				entity: "muscle_mass_pct",
				get label() {
					return t("metrics.labels.muscle");
				},
				format: percent,
			},
			{
				entity: "fat_ratio_pct",
				get label() {
					return t("metrics.labels.fat");
				},
				format: percent,
			},
		],
	},
	"nerve-health": {
		get title() {
			return t("metrics.names.nerveHealth");
		},
		icon: Footprints,
		tone: "body",
		entity: "nerve_health_score_feet",
		unit: "",
		format: fixed(0),
	},
	"vascular-age": {
		get title() {
			return t("metrics.names.vascularAge");
		},
		icon: Heart,
		tone: "heart",
		entity: "vascular_age",
		get unit() {
			return t("metrics.units.years");
		},
		format: fixed(0),
	},
	"pulse-wave-velocity": {
		get title() {
			return t("metrics.names.pulseWaveVelocity");
		},
		icon: Gauge,
		tone: "heart",
		entity: "pulse_wave_velocity",
		unit: "m/s",
		format: fixed(1),
	},
	"blood-pressure": {
		get title() {
			return t("metrics.names.bloodPressure");
		},
		get label() {
			return t("metrics.labels.bloodPressure");
		},
		get averageLabel() {
			return t("metrics.labels.bloodPressureAverage");
		},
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
	key: keyof Messages["design"]["data"]["areas"];
	title: string;
	/** What its section says while there is nothing in it. */
	empty: string;
	icon: LucideIcon;
	/** The area's hue: a token in styles.css, light and dark. */
	color: string;
	types: string[];
}[] = [
	{
		key: "sleep",
		get title() {
			return t("metrics.areas.sleep");
		},
		get empty() {
			return t("metrics.data.noSleep");
		},
		icon: Moon,
		color: "var(--area-sleep)",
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
		key: "heart",
		get title() {
			return t("metrics.areas.heart");
		},
		get empty() {
			return t("metrics.data.noHeart");
		},
		icon: Heart,
		color: "var(--area-heart)",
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
		key: "activity",
		get title() {
			return t("metrics.areas.activity");
		},
		get empty() {
			return t("metrics.data.noActivity");
		},
		icon: Flame,
		color: "var(--area-activity)",
		types: [
			"steps",
			"calories_total",
			"intensity_minutes_moderate",
			"intensity_minutes_vigorous",
		],
	},
	{
		key: "running",
		get title() {
			return t("metrics.areas.running");
		},
		get empty() {
			return t("metrics.data.noRunning");
		},
		icon: PersonRunning,
		color: "var(--area-running)",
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
		key: "recovery",
		get title() {
			return t("metrics.areas.recovery");
		},
		get empty() {
			return t("metrics.data.noRecovery");
		},
		icon: BatteryMedium,
		color: "var(--area-recovery)",
		types: ["recovery_score", "strain", "skin_temp", "skin_temp_deviation"],
	},
	{
		key: "stress",
		get title() {
			return t("metrics.areas.stress");
		},
		get empty() {
			return t("metrics.data.noStress");
		},
		icon: HeartPulse,
		color: "var(--area-stress)",
		types: [
			"stress_avg",
			"body_battery_highest",
			"body_battery_charged",
			"body_battery_drained",
		],
	},
	{
		key: "body",
		get title() {
			return t("metrics.areas.body");
		},
		get empty() {
			return t("metrics.data.noBody");
		},
		icon: PersonArmsSpread,
		color: "var(--area-body)",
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

const isNamed = (type: string): type is keyof Messages["metrics"]["types"] =>
	t.has(`metrics.types.${type}` as "metrics.types.steps");
/** A stored type's name; a type the catalogue doesn't have keeps its own. */
const nameOf = (d: DataType) =>
	isNamed(d.type) ? t(`metrics.types.${d.type}`) : d.label;

/** The units that are words; the rest are written the same everywhere. */
function unitOf(unit: string | null) {
	switch (unit) {
		case null:
		case "hours":
		case "score":
			return "";
		case "steps":
			return t("metrics.units.steps");
		case "years":
			return t("metrics.units.years");
		case "brpm":
			return t("metrics.units.breathsPerMinute");
		case "spm":
			return t("metrics.units.stepsPerMinute");
		default:
			return unit;
	}
}

/** A stored type as it is, for All data: its own name and unit, one line.
 *  `stored`: every type the member has, to leave out parts they lack. */
export function rawMetric(d: DataType, stored: DataType[] = []): Metric {
	const hourly = d.unit === "hours";
	const area = dataAreas.find((a) => a.types.includes(d.type));
	return {
		title: nameOf(d),
		icon: area?.icon ?? LineChart,
		color: area?.color,
		tone: /heart|hrv|blood|bp|pulse|vascular|spo2|respiration/.test(d.type)
			? "heart"
			: "body",
		entity: d.type,
		// Activity's flame is calories'.
		...(d.type === "steps" && { icon: Footprints }),
		...(d.type === "hrv_last_night_avg" && {
			band: ["hrv_balanced_low", "hrv_balanced_upper"] as [string, string],
		}),
		// Blood pressure is one reading, two numbers: systolic carries diastolic.
		...(d.type === "systolic_bp" && {
			title: t("metrics.names.bloodPressure"),
			pair: "diastolic_bp",
		}),
		// Garmin's split; WHOOP's total comes without one.
		...(d.type === "calories_total" &&
			stored.some((s) => s.type === "calories_resting") && {
				stack: {
					entities: ["calories_resting", "calories_active"] as [string, string],
					labels: [t("metrics.labels.resting"), t("metrics.labels.active")] as [
						string,
						string,
					],
				},
			}),
		// Garmin's week view: each day's range, highest over lowest.
		...(d.type === "body_battery_highest" && {
			title: t("metrics.names.bodyBattery"),
			pair: "body_battery_lowest",
			pairLabels: [t("metrics.labels.highest"), t("metrics.labels.lowest")] as [
				string,
				string,
			],
		}),
		unit: unitOf(d.unit),
		format: hourly
			? formatHours
			: d.unit === "/km"
				? (v) =>
						`${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, "0")}`
				: // Big numbers whole ("7,128 steps"), small ones to a tenth.
					(v) =>
						Math.abs(v) >= 100 || Number.isInteger(v)
							? formatNumber(Math.round(v))
							: formatNumber(v, 1),
	};
}

export type MetricKey = keyof typeof metrics;
export const metricKeys = Object.keys(metrics) as MetricKey[];

export const toneClass = {
	heart: "text-heart",
	body: "text-primary",
} satisfies Record<Metric["tone"], string>;

export type Reading = { date: Date; value: number };

/** The days that have a value, oldest first. Trends come one row per day. */
export function readings(trend: TrendPoint[] | undefined): Reading[] {
	return (trend ?? [])
		.filter((p) => p.value != null)
		.map((p) => ({ date: parseISO(p.date), value: p.value }));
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
		get title() {
			return t("metrics.areas.heart");
		},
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
		get title() {
			return t("metrics.areas.body");
		},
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
