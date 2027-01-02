/**
 * Which blood markers are due for a test: the biological age's inputs, then
 * a yearly core panel, each current, due soon or due from its latest result.
 * General recheck intervals for a healthy adult, not medical advice.
 */
import { differenceInCalendarDays, parseISO } from "date-fns";
import type { Marker } from "@/api/labs.query";
import { t } from "@/i18n";
import { PHENO_INPUTS, phenoAge } from "@/lib/phenoage";

/** The core panel beyond the biological age's inputs. */
export const CORE: { key: string; label: string }[] = [
	{
		key: "ldl-cholesterol",
		get label() {
			return t("home.markers.ldl");
		},
	},
	{
		key: "hdl-cholesterol",
		get label() {
			return t("home.markers.hdl");
		},
	},
	{
		key: "triglycerides",
		get label() {
			return t("home.markers.triglycerides");
		},
	},
	{
		key: "hba1c",
		get label() {
			return t("home.markers.hba1c");
		},
	},
	{
		key: "glucose",
		get label() {
			return t("home.markers.glucose");
		},
	},
	{
		key: "ferritin",
		get label() {
			return t("home.markers.ferritin");
		},
	},
	{
		key: "vitamin-d",
		get label() {
			return t("home.markers.vitaminD");
		},
	},
	{
		key: "vitamin-b12",
		get label() {
			return t("home.markers.vitaminB12");
		},
	},
	{
		key: "tsh",
		get label() {
			return t("home.markers.tsh");
		},
	},
	{
		key: "crp",
		get label() {
			return t("home.markers.crp");
		},
	},
	{
		key: "creatinine",
		get label() {
			return t("home.markers.creatinine");
		},
	},
	{
		key: "alt",
		get label() {
			return t("home.markers.alt");
		},
	},
	{
		key: "hemoglobin",
		get label() {
			return t("home.markers.haemoglobin");
		},
	},
];

/**
 * How long a normal result stays current, in days: the blood count, kidney
 * and liver markers move with illness, not month to month; ferritin runs low
 * more often in runners and anyone who menstruates. Unlisted: yearly.
 */
export const INTERVAL: Record<string, number> = {
	hemoglobin: 730,
	mcv: 730,
	rdw: 730,
	"white-blood-cells": 730,
	lymphocytes: 730,
	creatinine: 730,
	alt: 730,
	alp: 730,
	albumin: 730,
	tsh: 730,
	"vitamin-b12": 730,
	ferritin: 270,
};
export const YEARLY = 365;
/** An out-of-range result is rechecked this soon: was it a one-off, did a change work? */
export const OUT_OF_RANGE = 90;
/** Due soon this many days before a marker falls due. */
export const DUE_SOON = 60;

/** Glucose and lipids are read fasting. */
const FASTING = [
	"glucose",
	"triglycerides",
	"ldl-cholesterol",
	"hdl-cholesterol",
];

export type TestStatus = "current" | "soon" | "due";
export type TestItem = {
	key: string;
	label: string;
	/** The oldest of the markers it comes from, ISO; null when one is missing. */
	date: string | null;
	status: TestStatus;
	outOfRange: boolean;
};

export function bloodTests(
	markers: Pick<Marker, "key" | "latest">[],
	birthDate: string | null,
	today: Date,
) {
	const byKey = new Map(markers.map((m) => [m.key, m.latest]));
	const item = (key: string, label: string, from: string[]): TestItem => {
		const latest = from.map((k) => byKey.get(k));
		const dates = latest.map((l) => l?.collectedAt ?? null);
		const date = dates.includes(null) ? null : ([...dates].sort()[0] as string);
		const outOfRange = latest.some(
			(l) => l?.flag === "low" || l?.flag === "high",
		);
		const interval = outOfRange
			? OUT_OF_RANGE
			: Math.min(...from.map((k) => INTERVAL[k] ?? YEARLY));
		const left =
			date === null
				? -1
				: interval - differenceInCalendarDays(today, parseISO(date));
		const status: TestStatus =
			left < 0 ? "due" : left <= DUE_SOON ? "soon" : "current";
		return { key, label, date, status, outOfRange };
	};

	const age = phenoAge(markers, birthDate, today);
	const ageItems = Object.entries(PHENO_INPUTS).map(([key, spec]) =>
		item(key, spec.label, spec.from),
	);
	// Glucose, creatinine and CRP are in both: listed once, with the age.
	const ageFrom = new Set(Object.values(PHENO_INPUTS).flatMap((i) => i.from));
	const panelItems = CORE.filter((c) => !ageFrom.has(c.key)).map((c) =>
		item(c.key, c.label, [c.key]),
	);
	const all = [...ageItems, ...panelItems];
	const toAsk = all.filter((i) => i.status !== "current");
	return {
		/** Whether the biological age can be worked out today. */
		ageOk: age.ok,
		ageItems,
		panelItems,
		/** Overdue or never tested: what the prompt on Home is for. */
		due: all.filter((i) => i.status === "due"),
		/** Overdue or due soon: what the next test should include. */
		toAsk,
		fasting: toAsk.some((i) => FASTING.includes(i.key)),
	};
}
