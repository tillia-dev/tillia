// A biological-age ESTIMATE from routine blood work.
//
// Levine et al. 2018, "PhenoAge": nine blood markers and the age at the draw
// give a ten-year mortality-risk score, which is re-expressed as the age that
// risk would be typical for. It is a research formula, not a diagnosis, and a
// single draw moves it; the caller says so. It refuses to give a number when
// an input is missing or old: a guess would look as exact as a measurement.
import type { Marker } from "@/api/labs.query";
import { t } from "@/i18n";

/** Inputs older than this are not "now" any more. */
export const STALE_DAYS = 548; // about 18 months

type Input = {
	/** What the person sees. */
	label: string;
	unit: string;
	/** Where it comes from in the member's markers, as catalogue keys. */
	from: string[];
	/** The value shown, in `unit`, from the markers' canonical values. */
	use: (v: number[]) => number;
	/** The shown value as the formula takes it, when that differs (CRP's log). */
	term?: (v: number) => number;
	/** The formula's coefficient. */
	weight: number;
};

// Canonical units match the formula's own (SI): albumin g/L, creatinine
// µmol/L, glucose mmol/L, ALP U/L, WBC 10⁹/L. CRP is mg/L here; the formula
// takes ln(mg/dL), and a value under the assay's floor is read as the floor.
export const PHENO_INPUTS: Record<string, Input> = {
	albumin: {
		get label() {
			return t("home.markers.albumin");
		},
		unit: "g/L",
		from: ["albumin"],
		use: ([a]) => a as number,
		weight: -0.0336,
	},
	creatinine: {
		get label() {
			return t("home.markers.creatinine");
		},
		unit: "µmol/L",
		from: ["creatinine"],
		use: ([a]) => a as number,
		weight: 0.0095,
	},
	glucose: {
		get label() {
			return t("home.markers.glucose");
		},
		unit: "mmol/L",
		from: ["glucose"],
		use: ([a]) => a as number,
		weight: 0.1953,
	},
	crp: {
		get label() {
			return t("home.markers.crp");
		},
		unit: "mg/L",
		from: ["crp"],
		use: ([a]) => a as number,
		term: (v) => Math.log(Math.max(v, 0.1) / 10),
		weight: 0.0954,
	},
	lymphocytes: {
		get label() {
			return t("home.markers.lymphocytes");
		},
		get unit() {
			return t("home.markers.ofWhiteCells");
		},
		from: ["lymphocytes", "white-blood-cells"],
		use: ([l, w]) => ((l as number) / (w as number)) * 100,
		weight: -0.012,
	},
	mcv: {
		get label() {
			return t("home.markers.mcv");
		},
		unit: "fL",
		from: ["mcv"],
		use: ([a]) => a as number,
		weight: 0.0268,
	},
	rdw: {
		get label() {
			return t("home.markers.rdw");
		},
		unit: "%",
		from: ["rdw"],
		use: ([a]) => a as number,
		weight: 0.3306,
	},
	alp: {
		get label() {
			return t("home.markers.alp");
		},
		unit: "U/L",
		from: ["alp"],
		use: ([a]) => a as number,
		weight: 0.00188,
	},
	wbc: {
		get label() {
			return t("home.markers.whiteCells");
		},
		unit: "10⁹/L",
		from: ["white-blood-cells"],
		use: ([a]) => a as number,
		weight: 0.0554,
	},
};

const INTERCEPT = -19.9067;
const AGE_WEIGHT = 0.0804;
const GAMMA = 0.0076927;

export type InputRow = {
	key: string;
	label: string;
	unit: string;
	/** What the formula used, in `unit` (lymphocytes as a percentage), null when it can't be. */
	value: number | null;
	/** The oldest of the markers it comes from, ISO. */
	date: string | null;
	status: "used" | "missing" | "stale";
};

export type PhenoResult =
	| {
			ok: true;
			/** The estimate, in years. */
			age: number;
			/** Age on the day of the newest draw used. */
			chronological: number;
			/** age - chronological: negative is younger. */
			delta: number;
			/** The newest draw date used. */
			asOf: string;
			/** Distinct draw dates the inputs came from. */
			draws: string[];
			inputs: InputRow[];
	  }
	| {
			ok: false;
			/** In words: "CRP", "birth date in Settings". */
			needs: string[];
			inputs: InputRow[];
	  };

const DAY = 86_400_000;
const years = (from: Date, to: Date) =>
	(to.getTime() - from.getTime()) / (365.25 * DAY);

export function phenoAge(
	markers: Pick<Marker, "key" | "latest">[],
	birthDate: string | null,
	today: Date,
): PhenoResult {
	const byKey = new Map(markers.map((m) => [m.key, m.latest]));
	const inputs: InputRow[] = Object.entries(PHENO_INPUTS).map(([key, spec]) => {
		const found = spec.from.map((k) => byKey.get(k));
		if (found.some((f) => !f))
			return {
				key,
				label: spec.label,
				unit: spec.unit,
				value: null,
				date: null,
				status: "missing",
			};
		const latest = found as NonNullable<(typeof found)[number]>[];
		const date = latest.map((l) => l.collectedAt).sort()[0] as string;
		const stale =
			(today.getTime() - new Date(date).getTime()) / DAY > STALE_DAYS;
		return {
			key,
			label: spec.label,
			unit: spec.unit,
			value: spec.use(latest.map((l) => l.value)),
			date,
			status: stale ? "stale" : "used",
		};
	});

	const needs = inputs.filter((i) => i.status !== "used").map((i) => i.label);
	const born = birthDate ? new Date(birthDate) : null;
	if (!born || Number.isNaN(born.getTime()))
		needs.push(t("home.age.birthDate"));
	if (needs.length > 0 || !born) return { ok: false, needs, inputs };

	const dates = inputs.map((i) => i.date as string).sort();
	const asOf = dates.at(-1) as string;
	const chronological = years(born, new Date(asOf));
	const xb =
		INTERCEPT +
		AGE_WEIGHT * chronological +
		Object.entries(PHENO_INPUTS).reduce((sum, [key, spec]) => {
			const v = inputs.find((i) => i.key === key)?.value as number;
			return sum + spec.weight * (spec.term ? spec.term(v) : v);
		}, 0);
	// Ten-year (120 month) mortality risk, then the age at which that risk is typical.
	const risk =
		1 - Math.exp((-Math.exp(xb) * (Math.exp(120 * GAMMA) - 1)) / GAMMA);
	const age = 141.50225 + Math.log(-0.00553 * Math.log(1 - risk)) / 0.090165;
	return {
		ok: true,
		age,
		chronological,
		delta: age - chronological,
		asOf,
		draws: [...new Set(dates.map((d) => d.slice(0, 10)))],
		inputs,
	};
}
