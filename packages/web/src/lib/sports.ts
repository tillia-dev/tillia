import {
	Activity as ActivityIcon,
	Bike,
	Dumbbell,
	Footprints,
	type LucideIcon,
	Mountain,
	Waves,
} from "lucide-react";
import type { ActivityKind } from "@/api/activities.query";
import { PersonRunning } from "@/components/area-icons";
import { t } from "@/i18n";
import en from "@/i18n/en/exercise";
import { formatNumber } from "@/i18n/format";
import { formatDistance, formatPace } from "@/lib/activity";

/** Each sport's name, hue and icon: the filter, the rows and a one-sport chart. */
export const SPORTS: Record<
	ActivityKind,
	{ label: string; color: string; icon: LucideIcon }
> = {
	running: {
		get label() {
			return t("exercise.sports.running");
		},
		color: "var(--color-sport-running)",
		icon: PersonRunning,
	},
	trail_running: {
		get label() {
			return t("exercise.sports.trailRunning");
		},
		color: "var(--color-sport-trail)",
		icon: Mountain,
	},
	cycling: {
		get label() {
			return t("exercise.sports.cycling");
		},
		color: "var(--color-sport-cycling)",
		icon: Bike,
	},
	swimming: {
		get label() {
			return t("exercise.sports.swimming");
		},
		color: "var(--color-sport-swimming)",
		icon: Waves,
	},
	strength_training: {
		get label() {
			return t("exercise.sports.strength");
		},
		color: "var(--color-sport-strength)",
		icon: Dumbbell,
	},
	walking: {
		get label() {
			return t("exercise.sports.walking");
		},
		color: "var(--color-sport-walking)",
		icon: Footprints,
	},
	other: {
		get label() {
			return t("exercise.sports.other");
		},
		color: "var(--color-sport-other)",
		icon: ActivityIcon,
	},
};

/** The filter's order, whatever order the API lists them in. */
export const SPORT_ORDER = Object.keys(SPORTS) as ActivityKind[];

/** Initialisms and hyphens that sentence case would get wrong. */
const SPELLINGS: [RegExp, string][] = [
	[/\bhiit\b/i, "HIIT"],
	[/\bbmx\b/i, "BMX"],
	[/\be bike\b/i, "E-bike"],
];

const isType = (key: string): key is keyof typeof en.types =>
	Object.hasOwn(en.types, key);

/** Garmin's type key as a readable name: "tennis_v2" -> "Tennis". */
export function sportName(typeKey: string): string {
	const key = typeKey.replace(/(_v\d+|_ws)+$/, "");
	if (isType(key)) return t(`exercise.types.${key}`);
	// A sport the catalogue doesn't know yet: Garmin's own word for it.
	const words = key.replaceAll("_", " ");
	return SPELLINGS.reduce(
		(name, [pattern, spelling]) => name.replace(pattern, spelling),
		words.charAt(0).toUpperCase() + words.slice(1),
	);
}

type CadenceTerms = {
	label: string;
	avg: string;
	max: string;
	unit: string;
	/** Run and walk series count one leg, so the doubled one is preferred. */
	doubled: boolean;
};

/** How a sport's figures are told on the activity page. */
type SportDetail = {
	speed: "pace" | "kmh" | "swim";
	/** Null when the unit isn't known, so no number can be labelled. */
	cadence: CadenceTerms | null;
	/** The heading over cadence, running form and steps. */
	movement: string;
	/** Stride, vertical movement and ground contact. */
	runningForm: boolean;
	gradeAdjusted: boolean;
	steps: boolean;
	elevation: boolean;
};

const RUN: SportDetail = {
	speed: "pace",
	cadence: {
		get label() {
			return t("exercise.cadence.run");
		},
		get avg() {
			return t("exercise.cadence.runAvg");
		},
		get max() {
			return t("exercise.cadence.runMax");
		},
		get unit() {
			return t("exercise.units.spm");
		},
		doubled: true,
	},
	get movement() {
		return t("exercise.stats.runningDynamics");
	},
	runningForm: true,
	gradeAdjusted: true,
	steps: true,
	elevation: true,
};

export const SPORT_DETAIL: Record<ActivityKind, SportDetail> = {
	running: RUN,
	trail_running: RUN,
	// A lifting session's figures are its sets; anything else it recorded is
	// shown as it always was.
	strength_training: RUN,
	cycling: {
		speed: "kmh",
		cadence: {
			get label() {
				return t("exercise.cadence.plain");
			},
			get avg() {
				return t("exercise.cadence.avg");
			},
			get max() {
				return t("exercise.cadence.max");
			},
			get unit() {
				return t("exercise.units.rpm");
			},
			doubled: false,
		},
		get movement() {
			return t("exercise.cadence.plain");
		},
		runningForm: false,
		gradeAdjusted: false,
		steps: false,
		elevation: true,
	},
	swimming: {
		speed: "swim",
		cadence: {
			get label() {
				return t("exercise.cadence.stroke");
			},
			get avg() {
				return t("exercise.cadence.strokeAvg");
			},
			get max() {
				return t("exercise.cadence.strokeMax");
			},
			get unit() {
				return t("exercise.units.strokes");
			},
			doubled: false,
		},
		get movement() {
			return t("exercise.cadence.stroke");
		},
		runningForm: false,
		gradeAdjusted: false,
		steps: false,
		elevation: false,
	},
	walking: {
		speed: "pace",
		cadence: {
			get label() {
				return t("exercise.cadence.plain");
			},
			get avg() {
				return t("exercise.cadence.avg");
			},
			get max() {
				return t("exercise.cadence.max");
			},
			get unit() {
				return t("exercise.units.spm");
			},
			doubled: true,
		},
		get movement() {
			return t("exercise.cadence.plain");
		},
		runningForm: false,
		gradeAdjusted: false,
		steps: true,
		elevation: true,
	},
	other: {
		speed: "kmh",
		cadence: null,
		get movement() {
			return t("exercise.stats.steps");
		},
		runningForm: false,
		gradeAdjusted: false,
		steps: true,
		elevation: true,
	},
};

/** A ride's speed, "28.4 km/h". */
export function formatSpeed(metresPerSecond: number) {
	return t("exercise.quantity", {
		value: formatNumber(metresPerSecond * 3.6, 1),
		unit: "km/h",
	});
}

/** A swim's pace per 100 m, "1:52 /100m". */
export function formatSwimPace(metresPerSecond: number) {
	// Rounded before splitting, so it can't read "1:60".
	const s = Math.round(100 / metresPerSecond);
	return t("exercise.quantity", {
		value: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`,
		unit: t("exercise.units.per100m"),
	});
}

/** A speed in the sport's own terms: a pace, km/h, or a pace per 100 m. */
export function formatSportSpeed(
	kind: ActivityKind,
	metresPerSecond: number | null,
): string {
	if (!metresPerSecond || metresPerSecond <= 0) return "--";
	const { speed } = SPORT_DETAIL[kind];
	if (speed === "kmh") return formatSpeed(metresPerSecond);
	if (speed === "swim") return formatSwimPace(metresPerSecond);
	return formatPace(metresPerSecond);
}

/** A pool's distance is told in metres, everything else's in km. */
export function formatSportDistance(
	kind: ActivityKind,
	metres: number | null,
): string {
	if (kind === "swimming" && metres)
		return t("exercise.quantity", { value: formatNumber(metres), unit: "m" });
	return formatDistance(metres);
}
