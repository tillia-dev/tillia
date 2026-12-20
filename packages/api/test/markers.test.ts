/**
 * A blood result is only plotted when its label is a marker we know and its
 * unit converts to that marker's unit. A wrong match or a wrong factor would
 * put a false point on someone's chart, so both are held to real labels as
 * French and English reports print them, and to conversions checked by hand.
 */
import { describe, expect, test } from "bun:test";
import {
	customMarkerKey,
	markerCatalogue,
	markers,
	matchMarker,
	normaliseUnit,
	toCanonical,
} from "../src/lib/markers";

describe("matchMarker", () => {
	test.each([
		["LDL Cholestérol", "ldl-cholesterol"],
		["Cholestérol LDL", "ldl-cholesterol"],
		["LDL-Cholestérol (calculé)", "ldl-cholesterol"],
		["Cholestérol HDL", "hdl-cholesterol"],
		["CHOLESTEROL TOTAL", "total-cholesterol"],
		["Triglycérides", "triglycerides"],
		["HbA1c", "hba1c"],
		["Hémoglobine glyquée", "hba1c"],
		["Hémoglobine", "hemoglobin"],
		["Vitamine D (25-OH)", "vitamin-d"],
		["25-OH Vitamine D", "vitamin-d"],
		["Vitamine D2+D3", "vitamin-d"],
		["TSH", "tsh"],
		["TSH u.s (Thyréostimuline)", "tsh"],
		["Rapport cholestérol total / HDL", "total-hdl-ratio"],
		["V.G.M", "mcv"],
		["T.C.M.H", "mch"],
		["C.C.M.H", "mchc"],
		["I.D.C", "rdw"],
		["VMP", "mpv"],
		["Clairance calculée de la créatinine", "creatinine-clearance"],
		["DFG estimé selon l'équation CKD-EPI", "egfr"],
		["PARATHORMONE (PTH intacte)", "pth"],
		["RAPPORT TOTAL/HDL", "total-hdl-ratio"],
		["Score FIB-4", "fib4"],
		["TRANSAMINASES (SGOT-ASAT)", "ast"],
		["TRANSAMINASES (SGPT-ALAT)", "alt"],
		["TSH ultrasensible", "tsh"],
		["Ferritine", "ferritin"],
		["CRP", "crp"],
		["Protéine C réactive", "crp"],
		["Glycémie à jeun", "glucose"],
		["Glycémie (à jeun)", "glucose"],
		["Créatinine", "creatinine"],
		["Créatinine (Jaffé)", "creatinine"],
		["Leucocytes", "white-blood-cells"],
		["Polynucléaires neutrophiles", "neutrophils"],
		["Gamma GT", "ggt"],
		["ASAT (TGO)", "ast"],
		["T4 libre", "free-t4"],
	])("%s → %s", (label, key) => {
		expect(matchMarker(label)).toBe(key);
	});

	// An unknown label stays unmapped for a person, rather than guessed.
	test.each(["Antigène HBs", "Something printed", ""])(
		"%s is no marker",
		(label) => {
			expect(matchMarker(label)).toBeNull();
		},
	);
});

describe("toCanonical", () => {
	test("glucose: mg/dL and g/L to mmol/L", () => {
		expect(toCanonical("glucose", 90, "mg/dL")).toEqual({
			value: 4.996,
			unit: "mmol/L",
		});
		expect(toCanonical("glucose", 0.92, "g/L")?.value).toBe(5.107);
	});

	test("LDL: mg/dL and g/L to mmol/L", () => {
		expect(toCanonical("ldl-cholesterol", 130, "mg/dL")?.value).toBe(3.362);
		expect(toCanonical("ldl-cholesterol", 1.3, "g/l")?.value).toBe(3.362);
	});

	test("creatinine mg/dL to µmol/L; already µmol/L however it is spelled", () => {
		expect(toCanonical("creatinine", 1, "mg/dL")?.value).toBe(88.42);
		expect(toCanonical("creatinine", 75, "µmol/L")?.value).toBe(75);
		expect(toCanonical("creatinine", 75, "μmol / l")?.value).toBe(75);
		expect(toCanonical("creatinine", 75, "umol/L")?.value).toBe(75);
	});

	test("vitamin D nmol/L to ng/mL; ferritin ng/mL = µg/L", () => {
		expect(toCanonical("vitamin-d", 75, "nmol/L")?.value).toBe(30.05);
		expect(toCanonical("ferritin", 80, "ng/mL")).toEqual({
			value: 80,
			unit: "µg/L",
		});
	});

	test("hemoglobin g/L to g/dL; white cells /mm³ and G/L to 10⁹/L", () => {
		expect(toCanonical("hemoglobin", 142, "g/L")?.value).toBe(14.2);
		expect(toCanonical("white-blood-cells", 6200, "/mm³")?.value).toBe(6.2);
		expect(toCanonical("white-blood-cells", 6.2, "G/L")?.value).toBe(6.2);
		expect(toCanonical("white-blood-cells", 6.2, "x10^9/L")?.value).toBe(6.2);
		expect(toCanonical("white-blood-cells", 6.2, "10⁹/L")?.value).toBe(6.2);
	});

	test("HbA1c from IFCC mmol/mol to %", () => {
		expect(toCanonical("hba1c", 48, "mmol/mol")?.value).toBe(6.543);
	});

	// A percentage of white cells is not a count, and no unit is no unit:
	// such a point is not plotted rather than plotted wrong.
	test("an unknown, incompatible or missing unit converts to nothing", () => {
		expect(toCanonical("neutrophils", 55, "%")).toBeNull();
		expect(toCanonical("glucose", 5, "furlongs")).toBeNull();
		expect(toCanonical("glucose", 5, null)).toBeNull();
		expect(toCanonical("not-a-marker", 5, "mmol/L")).toBeNull();
	});

	test("every marker converts from its own canonical unit unchanged", () => {
		for (const m of markers)
			expect(toCanonical(m.key, 1.5, m.unit)).toEqual({
				value: 1.5,
				unit: m.unit,
			});
	});
});

test("normaliseUnit folds spellings of one unit together", () => {
	expect(normaliseUnit("µmol/L")).toBe("umol/l");
	expect(normaliseUnit("10*9/L")).toBe("10^9/l");
	expect(normaliseUnit("/mm³")).toBe("/mm3");
});

test("the catalogue: about 45 markers, unique kebab-case keys", () => {
	expect(markerCatalogue.length).toBeGreaterThanOrEqual(45);
	const keys = markerCatalogue.map((m) => m.key);
	expect(new Set(keys).size).toBe(keys.length);
	for (const k of keys) expect(k).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
});

describe("the white cell differential", () => {
	test("a share is its own marker, a count keeps the count's", () => {
		expect(matchMarker("Neutrophiles", "%")).toBe("neutrophils-pct");
		expect(matchMarker("Neutrophiles", "/mm3")).toBe("neutrophils");
		// No unit to go on: the count, which a % can then never be plotted as.
		expect(matchMarker("Neutrophiles")).toBe("neutrophils");
		expect(toCanonical("neutrophils", 55, "%")).toBeNull();
		expect(toCanonical("neutrophils-pct", 55, "%")).toEqual({
			value: 55,
			unit: "%",
		});
	});
});

describe("a protein electrophoresis", () => {
	// Each fraction is printed in g/l and again in %; only g/l is the marker,
	// a share of total protein would plot a false point on its trend.
	test.each([
		["Albumine", "albumin"],
		["Alpha−1 globulines", "alpha-1-globulin"],
		["Alpha−2 globulines", "alpha-2-globulin"],
		["Béta−1 globulines", "beta-1-globulin"],
		["Béta−2 globulines", "beta-2-globulin"],
		["Gamma globulines", "gamma-globulin"],
	])("%s in g/l → %s, in % → nothing", (label, key) => {
		expect(matchMarker(label, "g/l")).toBe(key);
		expect(matchMarker(label, "%")).toBeNull();
	});

	test("the short % labels and the ratio", () => {
		expect(matchMarker("Alpha 1", "%")).toBeNull();
		expect(matchMarker("Gamma", "%")).toBeNull();
		expect(matchMarker("Gamma GT", "UI/L")).toBe("ggt");
		expect(matchMarker("Rapp. A/G", null)).toBe("albumin-globulin-ratio");
		expect(toCanonical("albumin-globulin-ratio", 2.26, null)).toEqual({
			value: 2.26,
			unit: "ratio",
		});
	});

	test("a % stays on markers measured in %", () => {
		expect(matchMarker("HbA1c", "%")).toBe("hba1c");
		expect(matchMarker("Neutrophiles", "%")).toBe("neutrophils-pct");
	});
});

describe("markers printed without a unit", () => {
	test("an index or a ratio is its own unit, but a concentration never is", () => {
		expect(toCanonical("fib4", 1.1, null)).toEqual({
			value: 1.1,
			unit: "index",
		});
		expect(toCanonical("rdw", 13.2, null)).toEqual({ value: 13.2, unit: "%" });
		// A missing unit on a glucose could be mmol/L or g/L: 5 or 5.5 apart.
		expect(toCanonical("glucose", 5, null)).toBeNull();
	});

	test("PTH converts pmol/L to pg/mL", () => {
		expect(toCanonical("pth", 5, "pmol/L")).toEqual({
			value: 47.15,
			unit: "pg/mL",
		});
	});
});

// A member's own marker is keyed by its name, so the same analyte confirmed
// twice (or proposed by the reader with other accents or punctuation) is one
// trend line, and its key can never be a catalogue key.
describe("a member's own markers", () => {
	test.each([
		["Lipase", "x-lipase"],
		["  Anti-TPO (Ac)  ", "x-anti-tpo-ac"],
		["Élastase fécale", "x-elastase-fecale"],
		["Vitamin B1 / thiamine", "x-vitamin-b1-thiamine"],
		["a".repeat(80), `x-${"a".repeat(60)}`],
		[`${"a".repeat(59)} b`, `x-${"a".repeat(59)}`],
	])("%s is %s", (name, key) => {
		expect(customMarkerKey(name)).toBe(key);
	});

	test("a name with nothing to key it by is no marker", () => {
		expect(customMarkerKey("—")).toBeNull();
		expect(customMarkerKey("  ")).toBeNull();
		expect(customMarkerKey("()")).toBeNull();
	});

	test("no catalogue key looks like one", () => {
		for (const m of markerCatalogue) expect(m.key).not.toStartWith("x-");
	});

	test("nothing converts: a value counts in its printed unit, and only with one", () => {
		expect(toCanonical("x-lipase", 42, " U/L ")).toEqual({
			value: 42,
			unit: "U/L",
		});
		expect(toCanonical("x-lipase", 42, null)).toBeNull();
		expect(toCanonical("x-lipase", 42, "")).toBeNull();
	});
});
