// Blood markers grouped by the part of the body they speak to, each group
// counted as "n of m in the lab's range". A count, not a score: every number
// on the card can be checked against the lab report by eye.
import { differenceInCalendarDays, parseISO } from "date-fns";
import type { Marker } from "@/api/labs.query";
import { t } from "@/i18n";
import { STALE_DAYS } from "@/lib/phenoage";

/** Each marker sits in exactly one area, so none is counted twice. */
export const BLOOD_AREAS = [
	{
		key: "heart",
		get title() {
			return t("home.bloodAreas.heart");
		},
		markers: [
			"ldl-cholesterol",
			"hdl-cholesterol",
			"total-cholesterol",
			"non-hdl-cholesterol",
			"total-hdl-ratio",
			"triglycerides",
		],
	},
	{
		key: "metabolism",
		get title() {
			return t("home.bloodAreas.metabolism");
		},
		markers: ["glucose", "hba1c", "insulin", "uric-acid"],
	},
	{
		key: "liver",
		get title() {
			return t("home.bloodAreas.liver");
		},
		markers: [
			"alt",
			"ast",
			"ggt",
			"alp",
			"bilirubin",
			"albumin",
			"total-protein",
			"fib4",
			"albumin-globulin-ratio",
			"alpha-1-globulin",
			"alpha-2-globulin",
			"beta-1-globulin",
			"beta-2-globulin",
			"gamma-globulin",
		],
	},
	{
		key: "kidney",
		get title() {
			return t("home.bloodAreas.kidney");
		},
		markers: [
			"creatinine",
			"egfr",
			"creatinine-clearance",
			"urea",
			"sodium",
			"potassium",
			"chloride",
		],
	},
	{
		key: "hormones",
		get title() {
			return t("home.bloodAreas.hormones");
		},
		markers: [
			"tsh",
			"free-t3",
			"free-t4",
			"cortisol",
			"testosterone",
			"psa",
			"pth",
		],
	},
	{
		key: "blood",
		get title() {
			return t("home.bloodAreas.blood");
		},
		markers: [
			"hemoglobin",
			"hematocrit",
			"red-blood-cells",
			"mcv",
			"mch",
			"mchc",
			"rdw",
			"platelets",
			"mpv",
			"white-blood-cells",
			"neutrophils",
			"lymphocytes",
			"monocytes",
			"eosinophils",
			"basophils",
		],
	},
	{
		key: "inflammation",
		get title() {
			return t("home.bloodAreas.inflammation");
		},
		markers: ["crp", "esr"],
	},
	{
		key: "nutrients",
		get title() {
			return t("home.bloodAreas.nutrients");
		},
		markers: [
			"vitamin-d",
			"vitamin-b12",
			"folate",
			"ferritin",
			"iron",
			"transferrin",
			"transferrin-saturation",
			"magnesium",
			"calcium",
		],
	},
] as const;

export type AreaStatus = {
	key: string;
	title: string;
	/** Recent results, outside the lab's range first. */
	markers: Marker[];
	/** Recent results with a lab range, and how many sit inside it. */
	inRange: number;
	ranged: number;
	/** Tested once, but not in the last ~18 months: not counted. */
	stale: Marker[];
	tone: "good" | "warn" | "none";
};

const isStale = (m: Marker, today: Date) =>
	differenceInCalendarDays(today, parseISO(m.latest.collectedAt)) > STALE_DAYS;

const isOut = (m: Marker) =>
	m.latest.flag === "low" || m.latest.flag === "high";

/** The areas with at least one result, in BLOOD_AREAS order. */
export function bloodAreas(
	markers: Marker[],
	today = new Date(),
): AreaStatus[] {
	const byKey = new Map(markers.map((m) => [m.key, m]));
	return BLOOD_AREAS.flatMap((area) => {
		const tested = area.markers
			.map((k) => byKey.get(k))
			.filter((m): m is Marker => m !== undefined);
		if (tested.length === 0) return [];
		const recent = tested.filter((m) => !isStale(m, today));
		const ranged = recent.filter((m) => m.latest.flag !== null);
		const out = ranged.filter(isOut);
		return [
			{
				key: area.key,
				title: area.title,
				markers: [...out, ...recent.filter((m) => !isOut(m))],
				inRange: ranged.length - out.length,
				ranged: ranged.length,
				stale: tested.filter((m) => isStale(m, today)),
				tone: ranged.length === 0 ? "none" : out.length ? "warn" : "good",
			},
		];
	});
}
