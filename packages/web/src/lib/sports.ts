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
import { formatDistance, formatPace } from "@/lib/activity";

/** Each sport's name, hue and icon: the filter, the rows and a one-sport chart. */
export const SPORTS: Record<
	ActivityKind,
	{ label: string; color: string; icon: LucideIcon }
> = {
	running: {
		label: "Running",
		color: "var(--color-sport-running)",
		icon: PersonRunning,
	},
	trail_running: {
		label: "Trail running",
		color: "var(--color-sport-trail)",
		icon: Mountain,
	},
	cycling: {
		label: "Cycling",
		color: "var(--color-sport-cycling)",
		icon: Bike,
	},
	swimming: {
		label: "Swimming",
		color: "var(--color-sport-swimming)",
		icon: Waves,
	},
	strength_training: {
		label: "Strength",
		color: "var(--color-sport-strength)",
		icon: Dumbbell,
	},
	walking: {
		label: "Walking/hiking",
		color: "var(--color-sport-walking)",
		icon: Footprints,
	},
	other: {
		label: "Other",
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

/** Garmin's type key as a readable name: "tennis_v2" -> "Tennis". */
export function sportName(typeKey: string): string {
	const words = typeKey.replace(/(_v\d+|_ws)+$/, "").replaceAll("_", " ");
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
		label: "Run Cadence",
		avg: "Avg Run Cadence",
		max: "Max Run Cadence",
		unit: "spm",
		doubled: true,
	},
	movement: "Running Dynamics",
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
			label: "Cadence",
			avg: "Avg Cadence",
			max: "Max Cadence",
			unit: "rpm",
			doubled: false,
		},
		movement: "Cadence",
		runningForm: false,
		gradeAdjusted: false,
		steps: false,
		elevation: true,
	},
	swimming: {
		speed: "swim",
		cadence: {
			label: "Stroke Rate",
			avg: "Avg Stroke Rate",
			max: "Max Stroke Rate",
			unit: "strokes/min",
			doubled: false,
		},
		movement: "Stroke Rate",
		runningForm: false,
		gradeAdjusted: false,
		steps: false,
		elevation: false,
	},
	walking: {
		speed: "pace",
		cadence: {
			label: "Cadence",
			avg: "Avg Cadence",
			max: "Max Cadence",
			unit: "spm",
			doubled: true,
		},
		movement: "Cadence",
		runningForm: false,
		gradeAdjusted: false,
		steps: true,
		elevation: true,
	},
	other: {
		speed: "kmh",
		cadence: null,
		movement: "Steps",
		runningForm: false,
		gradeAdjusted: false,
		steps: true,
		elevation: true,
	},
};

/** A ride's speed, "28.4 km/h". */
export function formatSpeed(metresPerSecond: number) {
	return `${(metresPerSecond * 3.6).toFixed(1)} km/h`;
}

/** A swim's pace per 100 m, "1:52 /100m". */
export function formatSwimPace(metresPerSecond: number) {
	// Rounded before splitting, so it can't read "1:60".
	const s = Math.round(100 / metresPerSecond);
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} /100m`;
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
		return `${Math.round(metres).toLocaleString("en-US")} m`;
	return formatDistance(metres);
}
