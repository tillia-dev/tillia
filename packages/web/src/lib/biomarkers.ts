import { differenceInYears } from "date-fns";
import { t } from "@/i18n";

/** A band of a range: values from the previous band's `to` up to this one. */
export type Band = {
	to: number;
	label: string;
	/** good: within the range; warn: outside it the wrong way; info: outside
	 *  it in a way that's no cause for concern (more muscle, say). */
	tone: "good" | "warn" | "info";
};

/** BMI, WHO: under 18.5 underweight, 18.5 to 25 healthy, 25 and over high. */
export const bmiBands: Band[] = [
	{
		to: 18.5,
		get label() {
			return t("home.biomarkers.low");
		},
		tone: "warn",
	},
	{
		to: 25,
		get label() {
			return t("home.biomarkers.healthy");
		},
		tone: "good",
	},
	{
		to: Number.POSITIVE_INFINITY,
		get label() {
			return t("home.biomarkers.high");
		},
		tone: "warn",
	},
];

/** Visceral fat index (Withings and Tanita, 1 to 59): 12 and under healthy. */
export const visceralBands: Band[] = [
	{
		to: 13,
		get label() {
			return t("home.biomarkers.healthy");
		},
		tone: "good",
	},
	{
		to: Number.POSITIVE_INFINITY,
		get label() {
			return t("home.biomarkers.high");
		},
		tone: "warn",
	},
];

type Sex = "male" | "female";
type Normal = [from: number, to: number];

/**
 * Withings' normal ranges, as a % of body weight, from its support article
 * "What are the normal ranges for body composition?" (218500778): by sex and,
 * for fat and muscle, by age, for adults 20 to 79. Its scales mark where a
 * reading sits against these, below / within / above.
 */
const withings: Record<
	"fat" | "muscle",
	Record<Sex, { upTo: number; normal: Normal }[]>
> & { bone: Record<Sex, Normal> } = {
	fat: {
		female: [
			{ upTo: 39, normal: [22, 33] },
			{ upTo: 59, normal: [24, 34] },
			{ upTo: 79, normal: [25, 36] },
		],
		male: [
			{ upTo: 39, normal: [8, 20] },
			{ upTo: 59, normal: [11, 22] },
			{ upTo: 79, normal: [13, 25] },
		],
	},
	muscle: {
		female: [
			{ upTo: 39, normal: [63, 75.5] },
			{ upTo: 59, normal: [62, 73.5] },
			{ upTo: 79, normal: [60, 72.5] },
		],
		male: [
			{ upTo: 39, normal: [75, 89] },
			{ upTo: 59, normal: [73, 86] },
			{ upTo: 79, normal: [70, 84] },
		],
	},
	bone: { female: [2.5, 4], male: [3, 5] },
};

export type Person = { sex: Sex | null; birthDate: string | null };

/**
 * The bands for a body-composition share on the day of a weigh-in, or null
 * when no range covers this person (sex or birth date unset, or not 20 to 79).
 * Lean mass isn't in Withings' table: it is everything but fat, so its normal
 * range is the fat range's complement.
 */
export function compositionBands(
	kind: "fat" | "lean" | "muscle" | "bone",
	{ sex, birthDate }: Person,
	on: Date,
): Band[] | null {
	if (!sex || !birthDate) return null;
	const age = differenceInYears(on, new Date(`${birthDate}T00:00`));
	if (age < 20 || age > 79) return null;
	const byAge = (table: { upTo: number; normal: Normal }[]) =>
		table.find((r) => age <= r.upTo)?.normal;

	let normal: Normal | undefined;
	if (kind === "bone") normal = withings.bone[sex];
	else if (kind === "lean") {
		const fat = byAge(withings.fat[sex]);
		normal = fat && [100 - fat[1], 100 - fat[0]];
	} else normal = byAge(withings[kind][sex]);
	if (!normal) return null;

	// Below normal is worth a look for all four; above it only for fat.
	return [
		{ to: normal[0], label: t("home.biomarkers.belowNormal"), tone: "warn" },
		{ to: normal[1], label: t("home.biomarkers.normal"), tone: "good" },
		{
			to: Number.POSITIVE_INFINITY,
			label: t("home.biomarkers.aboveNormal"),
			tone: kind === "fat" ? "warn" : "info",
		},
	];
}

export function bandOf(bands: Band[], value: number) {
	return bands.find((b) => value < b.to) ?? bands.at(-1);
}

/** Height as Withings stores it, in metres. */
export const bmi = (weightKg: number, heightM: number) =>
	weightKg / heightM ** 2;
