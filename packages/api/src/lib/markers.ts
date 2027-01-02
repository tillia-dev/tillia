/**
 * The blood markers tillia knows, so a result read off a lab report can be
 * plotted over time: what it is called on English and French (EU) reports,
 * its canonical unit, and the units it can be converted from. A static list,
 * not a table: it changes with the code that relies on it.
 *
 * Matching and conversion are deliberately narrow. A label that isn't known
 * is left unmapped, and a unit that isn't listed for a marker converts to
 * nothing, so a point that can't be trusted is never plotted silently: a
 * person maps or accepts it in review.
 */
import type { Locale } from "../i18n/locales";
import de from "../i18n/markers.de";
import es from "../i18n/markers.es";
import fr from "../i18n/markers.fr";
import it from "../i18n/markers.it";
import nl from "../i18n/markers.nl";
import pt from "../i18n/markers.pt";

/** Turns a value in some unit into the marker's canonical unit. */
type Convert = (value: number) => number;

export type Marker = {
	/** Kebab-case, e.g. `ldl-cholesterol`. */
	key: string;
	name: string;
	/** One plain sentence on what it is, for the marker's page. */
	about: string;
	/** The canonical unit, as shown. */
	unit: string;
	/** Lowercase, as printed (accents and punctuation are ignored when matching). */
	aliases: (string | RegExp)[];
	/** Normalised unit spelling (see normaliseUnit) → conversion to `unit`. */
	conversions: Record<string, Convert>;
	/**
	 * Printed without a unit on some reports (an index, a ratio): a missing
	 * unit is then the marker's own. Never for a marker with several units.
	 */
	unitless?: true;
};

const same: Convert = (v) => v;
const times =
	(factor: number): Convert =>
	(v) =>
		v * factor;

// Shared unit tables.
const iuPerL = { "iu/l": same, "u/l": same, "ui/l": same };
const giga = {
	"10^9/l": same,
	"g/l": same,
	"giga/l": same,
	"10^3/ul": same,
	"/nl": same,
	"/mm3": times(0.001),
	"elements/mm3": times(0.001),
};
const mmolL = { "mmol/l": same, "meq/l": same };
/** Cholesterol fractions: mg/dL × 0.02586 = mmol/L. */
const cholesterol = {
	"mmol/l": same,
	"mg/dl": times(0.02586),
	"g/l": times(2.586),
};
const percent = { "%": same };

export const markers: Marker[] = [
	// Glucose and lipids
	{
		key: "glucose",
		name: "Glucose",
		about:
			"The sugar in your blood, your body's main fuel; measured fasting, it shows how well you keep blood sugar in check.",
		unit: "mmol/L",
		aliases: [
			"glucose",
			"glycemie",
			"glycemie a jeun",
			"glucose a jeun",
			"fasting glucose",
			"blood glucose",
			"glucose fasting",
			"glucose plasmatique",
		],
		conversions: {
			"mmol/l": same,
			"mg/dl": times(0.05551),
			"g/l": times(5.551),
		},
	},
	{
		key: "hba1c",
		name: "HbA1c",
		about:
			"The share of haemoglobin with sugar attached: your average blood sugar over the last two to three months.",
		unit: "%",
		aliases: [
			"hba1c",
			"hemoglobine glyquee",
			"hemoglobine glycosylee",
			"hemoglobine a1c",
			"glycated hemoglobin",
			"glycated haemoglobin",
			"hb a1c",
		],
		// IFCC mmol/mol → NGSP %.
		conversions: { "%": same, "mmol/mol": (v) => 0.09148 * v + 2.152 },
	},
	{
		key: "total-cholesterol",
		name: "Total cholesterol",
		about:
			"All the cholesterol carried in your blood, the good and the bad together.",
		unit: "mmol/L",
		aliases: [
			"cholesterol total",
			"total cholesterol",
			"cholesterol",
			"cholesterol totale",
		],
		conversions: cholesterol,
	},
	{
		key: "ldl-cholesterol",
		name: "LDL cholesterol",
		about:
			"The cholesterol that can build up in artery walls; the main cholesterol figure for heart risk.",
		unit: "mmol/L",
		aliases: [
			"ldl",
			"ldl c",
			"ldl cholesterol",
			"cholesterol ldl",
			"ldl cholesterol calcule",
			"cholesterol ldl calcule",
			"ldl calcule",
			"cholesterol ldl direct",
			"ldl direct",
		],
		conversions: cholesterol,
	},
	{
		key: "hdl-cholesterol",
		name: "HDL cholesterol",
		about:
			"The cholesterol that carries excess back to the liver; higher is generally better.",
		unit: "mmol/L",
		aliases: ["hdl", "hdl c", "hdl cholesterol", "cholesterol hdl"],
		conversions: cholesterol,
	},
	{
		key: "non-hdl-cholesterol",
		name: "Non-HDL cholesterol",
		about:
			"Total cholesterol minus HDL: every particle that can clog arteries, not just LDL.",
		unit: "mmol/L",
		aliases: [
			"non hdl cholesterol",
			"cholesterol non hdl",
			"non hdl",
			"cholesterol non hdl calcule",
		],
		conversions: cholesterol,
	},
	{
		key: "triglycerides",
		name: "Triglycerides",
		about:
			"Fats in the blood from food and made by the liver; they rise with sugar, alcohol and a recent meal.",
		unit: "mmol/L",
		aliases: ["triglycerides", "triglyceride", "tg"],
		conversions: {
			"mmol/l": same,
			"mg/dl": times(0.01129),
			"g/l": times(1.129),
		},
	},

	// Kidney and electrolytes
	{
		key: "creatinine",
		name: "Creatinine",
		about:
			"A waste product of muscle, cleared by the kidneys; it rises when the kidneys filter less (and with more muscle).",
		unit: "µmol/L",
		aliases: [
			"creatinine",
			"creatininemie",
			"creatinine serique",
			"creatinine plasmatique",
		],
		conversions: {
			"umol/l": same,
			"mg/dl": times(88.42),
			"mg/l": times(8.842),
		},
	},
	{
		key: "egfr",
		name: "eGFR",
		about:
			"An estimate of how much blood your kidneys filter each minute, worked out from creatinine, age and sex.",
		unit: "mL/min/1.73m²",
		aliases: [
			"egfr",
			"dfg",
			"dfg estime",
			"dfg estime selon l equation ckd epi",
			"debit de filtration glomerulaire",
			"debit de filtration glomerulaire estime",
			"estimated gfr",
			"ckd epi",
			"dfg ckd epi",
			"egfr ckd epi",
		],
		conversions: {
			"ml/min/1.73m2": same,
			"ml/min/1.73m^2": same,
			"ml/min/1,73m2": same,
			"ml/min/1,73m^2": same,
			"ml/min": same,
		},
	},
	{
		key: "creatinine-clearance",
		name: "Creatinine clearance",
		about:
			"How fast your kidneys clear creatinine from the blood: another measure of kidney filtering.",
		unit: "mL/min",
		aliases: [
			"clairance de la creatinine",
			"clairance calculee de la creatinine",
			"clairance creatinine",
			"creatinine clearance",
			"cockcroft",
			"clairance cockcroft",
		],
		conversions: { "ml/min": same },
	},
	{
		key: "urea",
		name: "Urea",
		about:
			"A waste product of protein, cleared by the kidneys; it moves with protein intake, hydration and kidney function.",
		unit: "mmol/L",
		aliases: ["uree", "urea", "uremie", "uree sanguine"],
		conversions: {
			"mmol/l": same,
			"g/l": times(16.65),
			"mg/dl": times(0.1665),
		},
	},
	{
		key: "uric-acid",
		name: "Uric acid",
		about:
			"A waste product of purines (in meat, seafood, beer); high levels can cause gout.",
		unit: "µmol/L",
		aliases: ["acide urique", "uric acid", "uricemie"],
		conversions: {
			"umol/l": same,
			"mg/dl": times(59.48),
			"mg/l": times(5.948),
		},
	},
	{
		key: "sodium",
		name: "Sodium",
		about:
			"The main salt in your blood; it reflects your water balance more than how much salt you eat.",
		unit: "mmol/L",
		aliases: ["sodium", "natremie", "na", "sodium na"],
		conversions: mmolL,
	},
	{
		key: "potassium",
		name: "Potassium",
		about:
			"A salt your muscles and heart need to work; kept in a narrow range by the kidneys.",
		unit: "mmol/L",
		aliases: ["potassium", "kaliemie", "k", "potassium k"],
		conversions: mmolL,
	},
	{
		key: "chloride",
		name: "Chloride",
		about:
			"A salt that moves with sodium and helps keep your fluids and acid balance steady.",
		unit: "mmol/L",
		aliases: ["chlore", "chlorure", "chlorures", "chloremie", "chloride"],
		conversions: mmolL,
	},
	{
		key: "calcium",
		name: "Calcium",
		about:
			"The mineral of bones and teeth, also needed for muscles and nerves; kept steady by PTH and vitamin D.",
		unit: "mmol/L",
		aliases: ["calcium", "calcemie", "calcium total", "calcium serique"],
		conversions: {
			"mmol/l": same,
			"mg/dl": times(0.2495),
			"mg/l": times(0.02495),
		},
	},
	{
		key: "magnesium",
		name: "Magnesium",
		about:
			"A mineral involved in muscles, nerves, sleep and energy; low levels can cause cramps and fatigue.",
		unit: "mmol/L",
		aliases: ["magnesium", "magnesemie", "magnesium serique"],
		conversions: {
			"mmol/l": same,
			"mg/dl": times(0.4114),
			"mg/l": times(0.04114),
		},
	},

	// Liver
	{
		key: "alt",
		name: "ALT",
		about:
			"A liver enzyme that leaks into the blood when liver cells are irritated, e.g. by fat, alcohol or a virus.",
		unit: "U/L",
		aliases: [
			"alt",
			"alat",
			"sgpt",
			"tgp",
			"alat tgp",
			"alat sgpt",
			"sgpt alat",
			"alanine aminotransferase",
			"transaminases alat",
			"transaminases sgpt alat",
		],
		conversions: iuPerL,
	},
	{
		key: "ast",
		name: "AST",
		about:
			"An enzyme in the liver and muscles; it rises with liver strain and also after hard exercise.",
		unit: "U/L",
		aliases: [
			"ast",
			"asat",
			"sgot",
			"tgo",
			"asat tgo",
			"asat sgot",
			"sgot asat",
			"aspartate aminotransferase",
			"transaminases asat",
			"transaminases sgot asat",
		],
		conversions: iuPerL,
	},
	{
		key: "ggt",
		name: "GGT",
		about:
			"A liver and bile duct enzyme; it rises notably with alcohol and with some medicines.",
		unit: "U/L",
		aliases: [
			"ggt",
			"gamma gt",
			"gamma glutamyl transferase",
			"gamma glutamyltransferase",
			"gamma glutamyl transpeptidase",
			"γgt",
			"γ gt",
		],
		conversions: iuPerL,
	},
	{
		key: "alp",
		name: "Alkaline phosphatase",
		about:
			"An enzyme from the liver's bile ducts and from bone; it rises with bile flow problems or bone growth.",
		unit: "U/L",
		aliases: ["phosphatases alcalines", "alkaline phosphatase", "alp", "pal"],
		conversions: iuPerL,
	},
	{
		key: "bilirubin",
		name: "Total bilirubin",
		about:
			"A yellow pigment from old red blood cells, cleared by the liver; mildly high levels are often harmless (Gilbert's).",
		unit: "µmol/L",
		aliases: [
			"bilirubine totale",
			"bilirubine",
			"total bilirubin",
			"bilirubin",
			"bilirubin total",
		],
		conversions: {
			"umol/l": same,
			"mg/dl": times(17.1),
			"mg/l": times(1.71),
		},
	},
	{
		key: "albumin",
		name: "Albumin",
		about:
			"The main protein in your blood, made by the liver; it reflects nutrition and liver health.",
		unit: "g/L",
		aliases: ["albumine", "albumin", "albuminemie", "albumine serique"],
		conversions: { "g/l": same, "g/dl": times(10) },
	},
	{
		key: "total-protein",
		name: "Total protein",
		about:
			"All the protein in your blood: albumin plus the antibodies and other globulins.",
		unit: "g/L",
		aliases: [
			"proteines totales",
			"protides totaux",
			"protidemie",
			"total protein",
			"proteines",
		],
		conversions: { "g/l": same, "g/dl": times(10) },
	},
	{
		key: "alpha-1-globulin",
		name: "Alpha-1 globulin",
		about:
			"Proteins such as alpha-1 antitrypsin, read from a protein electrophoresis; they rise with inflammation.",
		unit: "g/L",
		aliases: [
			"alpha 1 globulines",
			"alpha 1 globuline",
			"globulines alpha 1",
			"alpha 1 globulin",
			"alpha 1 globulins",
			"alpha 1",
		],
		conversions: { "g/l": same, "g/dl": times(10) },
	},
	{
		key: "alpha-2-globulin",
		name: "Alpha-2 globulin",
		about:
			"Proteins such as haptoglobin, read from a protein electrophoresis; they rise with inflammation and fall with red cell breakdown.",
		unit: "g/L",
		aliases: [
			"alpha 2 globulines",
			"alpha 2 globuline",
			"globulines alpha 2",
			"alpha 2 globulin",
			"alpha 2 globulins",
			"alpha 2",
		],
		conversions: { "g/l": same, "g/dl": times(10) },
	},
	{
		key: "beta-1-globulin",
		name: "Beta-1 globulin",
		about:
			"Proteins such as transferrin, read from a protein electrophoresis; they follow iron stores.",
		unit: "g/L",
		aliases: [
			"beta 1 globulines",
			"beta 1 globuline",
			"globulines beta 1",
			"beta 1 globulin",
			"beta 1 globulins",
			"beta 1",
		],
		conversions: { "g/l": same, "g/dl": times(10) },
	},
	{
		key: "beta-2-globulin",
		name: "Beta-2 globulin",
		about: "Proteins such as complement, read from a protein electrophoresis.",
		unit: "g/L",
		aliases: [
			"beta 2 globulines",
			"beta 2 globuline",
			"globulines beta 2",
			"beta 2 globulin",
			"beta 2 globulins",
			"beta 2",
		],
		conversions: { "g/l": same, "g/dl": times(10) },
	},
	{
		key: "gamma-globulin",
		name: "Gamma globulin",
		about:
			"Your antibodies, read from a protein electrophoresis; they rise with infection or immune activity.",
		unit: "g/L",
		aliases: [
			"gamma globulines",
			"gammaglobulines",
			"gamma globuline",
			"globulines gamma",
			"gamma globulin",
			"gamma globulins",
			"gammaglobulin",
			"gamma",
		],
		conversions: { "g/l": same, "g/dl": times(10) },
	},
	{
		key: "albumin-globulin-ratio",
		name: "Albumin/globulin ratio",
		about:
			"Albumin divided by all the globulins, from a protein electrophoresis.",
		unit: "ratio",
		aliases: [
			"rapp a g",
			"rapport a g",
			"rapport albumine globulines",
			"albumine globulines",
			"a g ratio",
			"albumin globulin ratio",
		],
		conversions: { ratio: same },
		unitless: true,
	},

	// Inflammation
	{
		key: "crp",
		name: "CRP",
		about:
			"A protein the liver makes during inflammation or infection; it rises within hours and falls as you recover.",
		unit: "mg/L",
		aliases: [
			"crp",
			"proteine c reactive",
			"c reactive protein",
			"crp ultrasensible",
			"crp us",
			"hs crp",
			"crp hs",
		],
		conversions: { "mg/l": same, "mg/dl": times(10) },
	},
	{
		key: "esr",
		name: "ESR",
		about:
			"How fast red cells settle in a tube; a slow, non-specific sign of inflammation.",
		unit: "mm/h",
		aliases: [
			"vitesse de sedimentation",
			"vs",
			"esr",
			"erythrocyte sedimentation rate",
			"vitesse de sedimentation 1ere heure",
		],
		conversions: { "mm/h": same, mm: same },
	},

	// Blood count
	{
		key: "hemoglobin",
		name: "Haemoglobin",
		about:
			"The protein in red blood cells that carries oxygen; low means anaemia.",
		unit: "g/dL",
		aliases: ["hemoglobine", "hemoglobin", "haemoglobin", "hb", "hgb"],
		conversions: {
			"g/dl": same,
			"g/100ml": same,
			"g/l": times(0.1),
			"mmol/l": times(1.611),
		},
	},
	{
		key: "hematocrit",
		name: "Haematocrit",
		about: "The share of your blood made up of red cells.",
		unit: "%",
		aliases: ["hematocrite", "hematocrit", "haematocrit", "hct", "ht"],
		conversions: { "%": same, "l/l": times(100) },
	},
	{
		key: "red-blood-cells",
		name: "Red blood cells",
		about: "How many red blood cells, which carry oxygen, are in your blood.",
		unit: "10¹²/L",
		aliases: [
			"hematies",
			"globules rouges",
			"erythrocytes",
			"red blood cells",
			"rbc",
			"numeration des hematies",
		],
		conversions: {
			"10^12/l": same,
			"t/l": same,
			"tera/l": same,
			"10^6/ul": same,
			"10^6/mm3": same,
			"millions/mm3": same,
			"m/ul": same,
		},
	},
	{
		key: "white-blood-cells",
		name: "White blood cells",
		about:
			"How many immune cells are in your blood; they rise with infection and inflammation.",
		unit: "10⁹/L",
		aliases: [
			"leucocytes",
			"globules blancs",
			"white blood cells",
			"wbc",
			"numeration des leucocytes",
		],
		conversions: giga,
	},
	{
		key: "platelets",
		name: "Platelets",
		about: "Small cell fragments that make your blood clot and stop bleeding.",
		unit: "10⁹/L",
		aliases: ["plaquettes", "thrombocytes", "platelets", "plt"],
		conversions: giga,
	},
	{
		key: "mcv",
		name: "MCV",
		about:
			"The average size of your red blood cells; small suggests low iron, large low B12 or folate.",
		unit: "fL",
		aliases: [
			"vgm",
			"volume globulaire moyen",
			"mcv",
			"mean corpuscular volume",
		],
		conversions: { fl: same, um3: same, u3: same },
	},
	{
		key: "mch",
		name: "MCH",
		about: "The average amount of haemoglobin in each red blood cell.",
		unit: "pg",
		aliases: [
			"tcmh",
			"teneur corpusculaire moyenne en hemoglobine",
			"mch",
			"mean corpuscular hemoglobin",
		],
		conversions: { pg: same },
	},
	{
		key: "mchc",
		name: "MCHC",
		about: "How concentrated the haemoglobin is inside your red blood cells.",
		unit: "g/dL",
		aliases: [
			"ccmh",
			"concentration corpusculaire moyenne en hemoglobine",
			"mchc",
			"mean corpuscular hemoglobin concentration",
		],
		// French reports often print g/dL as %.
		conversions: { "g/dl": same, "%": same, "g/l": times(0.1) },
	},
	{
		key: "mpv",
		name: "MPV",
		about: "The average size of your platelets; younger platelets are larger.",
		unit: "fL",
		aliases: [
			"vmp",
			"volume plaquettaire moyen",
			"mpv",
			"mean platelet volume",
		],
		conversions: { fl: same, um3: same, u3: same },
	},
	{
		key: "rdw",
		name: "RDW",
		about:
			"How much your red blood cells vary in size; it widens early in iron or vitamin deficiencies.",
		unit: "%",
		aliases: [
			"idc",
			"indice de distribution des globules rouges",
			"indice de distribution erythrocytaire",
			"rdw",
			"rdw cv",
			"red cell distribution width",
		],
		conversions: percent,
		unitless: true,
	},
	{
		key: "neutrophils",
		name: "Neutrophils",
		about:
			"The most common white blood cells, first to fight bacterial infections.",
		unit: "10⁹/L",
		aliases: [
			"polynucleaires neutrophiles",
			"neutrophiles",
			"neutrophils",
			"pnn",
		],
		conversions: giga,
	},
	{
		key: "lymphocytes",
		name: "Lymphocytes",
		about: "White blood cells that fight viruses and make antibodies.",
		unit: "10⁹/L",
		aliases: ["lymphocytes"],
		conversions: giga,
	},
	{
		key: "monocytes",
		name: "Monocytes",
		about:
			"White blood cells that clean up debris and fight lasting infections.",
		unit: "10⁹/L",
		aliases: ["monocytes"],
		conversions: giga,
	},
	{
		key: "eosinophils",
		name: "Eosinophils",
		about: "White blood cells involved in allergies and fighting parasites.",
		unit: "10⁹/L",
		aliases: [
			"polynucleaires eosinophiles",
			"eosinophiles",
			"eosinophils",
			"pne",
		],
		conversions: giga,
	},
	{
		key: "basophils",
		name: "Basophils",
		about: "The rarest white blood cells, involved in allergic reactions.",
		unit: "10⁹/L",
		aliases: ["polynucleaires basophiles", "basophiles", "basophils", "pnb"],
		conversions: giga,
	},

	// Iron
	// The differential as a share of the white cells: the same names, in %
	// (matchMarker picks these when the unit is %).
	...[
		["neutrophils", "Neutrophils"],
		["lymphocytes", "Lymphocytes"],
		["monocytes", "Monocytes"],
		["eosinophils", "Eosinophils"],
		["basophils", "Basophils"],
	].map(
		([key, name]): Marker => ({
			key: `${key}-pct`,
			name: `${name} (% of white cells)`,
			about: `The share of your white blood cells that are ${name?.toLowerCase()}.`,
			unit: "%",
			aliases: [],
			conversions: percent,
		}),
	),
	{
		key: "ferritin",
		name: "Ferritin",
		about:
			"Your iron stores; the earliest sign of running low on iron (it also rises with inflammation).",
		unit: "µg/L",
		aliases: ["ferritine", "ferritin", "ferritinemie"],
		conversions: { "ug/l": same, "ng/ml": same },
	},
	{
		key: "iron",
		name: "Serum iron",
		about:
			"The iron circulating in your blood right now; it swings through the day and with meals.",
		unit: "µmol/L",
		aliases: ["fer", "fer serique", "sideremie", "serum iron", "iron"],
		conversions: {
			"umol/l": same,
			"ug/dl": times(0.1791),
			"mg/l": times(17.91),
			"ug/l": times(0.01791),
		},
	},
	{
		key: "transferrin",
		name: "Transferrin",
		about:
			"The protein that carries iron in the blood; the body makes more when iron runs low.",
		unit: "g/L",
		aliases: ["transferrine", "transferrin", "siderophiline"],
		conversions: { "g/l": same, "mg/dl": times(0.01) },
	},
	{
		key: "transferrin-saturation",
		name: "Transferrin saturation",
		about:
			"How full your iron carriers are: how much iron is available to make red blood cells.",
		unit: "%",
		aliases: [
			"coefficient de saturation de la transferrine",
			"coefficient de saturation",
			"saturation de la transferrine",
			"cst",
			"transferrin saturation",
			"tsat",
		],
		conversions: percent,
	},

	// Vitamins
	{
		key: "vitamin-d",
		name: "Vitamin D (25-OH)",
		about:
			"Your vitamin D stores, made in the skin from sunlight; needed for bones, muscles and immunity.",
		unit: "ng/mL",
		aliases: [
			"vitamine d",
			"vitamine d 25 oh",
			"25 oh vitamine d",
			"vitamine d2 d3",
			"vitamine d totale",
			"25 hydroxyvitamine d",
			"25 hydroxy vitamine d",
			"25 oh d",
			"vitamin d",
			"vitamin d 25 oh",
			"25 oh vitamin d",
			"25 hydroxyvitamin d",
			"vitamine d 25 hydroxy",
			/^(25 oh |25 hydroxy )?vitamine? d( ?2)?( ?\+? ?d ?3)?( totale)?( 25 oh)?$/,
		],
		conversions: { "ng/ml": same, "ug/l": same, "nmol/l": times(0.4006) },
	},
	{
		key: "vitamin-b12",
		name: "Vitamin B12",
		about:
			"A vitamin needed for red blood cells and nerves, found in animal foods.",
		unit: "pmol/L",
		aliases: ["vitamine b12", "vitamin b12", "cobalamine", "cobalamin", "b12"],
		conversions: {
			"pmol/l": same,
			"pg/ml": times(0.7378),
			"ng/l": times(0.7378),
		},
	},
	{
		key: "folate",
		name: "Folate",
		about: "A B vitamin needed to make new cells, including red blood cells.",
		unit: "nmol/L",
		aliases: [
			"folates",
			"folate",
			"folates seriques",
			"acide folique",
			"vitamine b9",
			"vitamin b9",
			"folic acid",
		],
		conversions: {
			"nmol/l": same,
			"ng/ml": times(2.266),
			"ug/l": times(2.266),
		},
	},

	{
		key: "pth",
		name: "PTH",
		about:
			"Parathyroid hormone, which keeps blood calcium steady; it rises when vitamin D or calcium is low.",
		unit: "pg/mL",
		aliases: [
			"pth",
			"pth intacte",
			"parathormone",
			"parathormone pth intacte",
			"hormone parathyroidienne",
			"parathyroid hormone",
		],
		// 1 pmol/L = 9.43 pg/mL.
		conversions: { "pg/ml": same, "ng/l": same, "pmol/l": times(9.43) },
	},
	{
		key: "total-hdl-ratio",
		name: "Total / HDL cholesterol",
		about:
			"Total cholesterol divided by HDL; lower means a better balance for heart risk.",
		unit: "ratio",
		aliases: [
			"rapport total hdl",
			"rapport cholesterol total hdl",
			"rapport chol total hdl",
			"total hdl ratio",
			"cholesterol hdl ratio",
		],
		conversions: { ratio: same },
		unitless: true,
	},
	{
		key: "fib4",
		name: "FIB-4",
		about:
			"A score from age, liver enzymes and platelets that estimates the risk of liver scarring.",
		unit: "index",
		aliases: ["score fib 4", "fib 4", "fib4", "indice fib 4"],
		conversions: { index: same },
		unitless: true,
	},

	// Thyroid and hormones
	{
		key: "tsh",
		name: "TSH",
		about:
			"The pituitary's signal to the thyroid: high suggests an underactive thyroid, low an overactive one.",
		unit: "mIU/L",
		aliases: [
			"tsh",
			"tsh us",
			"tsh us thyreostimuline",
			"tsh ultrasensible",
			"thyreostimuline",
			"thyrotropine",
			"thyroid stimulating hormone",
		],
		conversions: {
			"miu/l": same,
			"mui/l": same,
			"uiu/ml": same,
			"uui/ml": same,
			"mu/l": same,
		},
	},
	{
		key: "free-t4",
		name: "Free T4",
		about:
			"The main thyroid hormone, which sets how fast your body burns energy.",
		unit: "pmol/L",
		aliases: ["t4 libre", "t4l", "ft4", "free t4", "thyroxine libre"],
		conversions: {
			"pmol/l": same,
			"ng/dl": times(12.87),
			"ng/l": times(1.287),
		},
	},
	{
		key: "free-t3",
		name: "Free T3",
		about: "The active form of thyroid hormone, made mostly from T4.",
		unit: "pmol/L",
		aliases: ["t3 libre", "t3l", "ft3", "free t3", "triiodothyronine libre"],
		conversions: {
			"pmol/l": same,
			"pg/ml": times(1.536),
			"ng/l": times(1.536),
		},
	},
	{
		key: "insulin",
		name: "Insulin",
		about:
			"The hormone that moves sugar into cells; high fasting levels suggest insulin resistance.",
		unit: "mIU/L",
		aliases: ["insuline", "insulin", "insulinemie", "insuline a jeun"],
		conversions: {
			"miu/l": same,
			"mui/l": same,
			"uiu/ml": same,
			"uui/ml": same,
			"pmol/l": times(0.144),
		},
	},
	{
		key: "testosterone",
		name: "Testosterone",
		about:
			"The main male sex hormone (also present in women); it affects muscle, energy and libido.",
		unit: "nmol/L",
		aliases: ["testosterone", "testosterone totale", "total testosterone"],
		conversions: {
			"nmol/l": same,
			"ng/ml": times(3.467),
			"ug/l": times(3.467),
			"ng/dl": times(0.03467),
		},
	},
	{
		key: "cortisol",
		name: "Cortisol",
		about:
			"The stress hormone; highest in the morning, so the time of the test matters.",
		unit: "nmol/L",
		aliases: ["cortisol", "cortisolemie", "cortisol matin"],
		conversions: {
			"nmol/l": same,
			"ug/dl": times(27.59),
			"ug/l": times(2.759),
		},
	},
	{
		key: "psa",
		name: "PSA",
		about:
			"A protein made by the prostate; used to watch for prostate enlargement or disease.",
		unit: "ng/mL",
		aliases: ["psa", "psa total", "antigene prostatique specifique"],
		conversions: { "ng/ml": same, "ug/l": same },
	},
];

const byKey = new Map(markers.map((m) => [m.key, m]));

export const getMarker = (key: string) => byKey.get(key);

const translated: Record<Locale, typeof fr> = {
	en: {},
	fr,
	es,
	pt,
	de,
	it,
	nl,
};

/** What a catalogue marker is called, and what it is, in a language. */
export const markerText = (marker: Marker, locale: Locale) =>
	translated[locale][marker.key] ?? marker;

/** What the API lists: every marker a result can be mapped to. */
export const catalogueIn = (locale: Locale) =>
	markers.map((m) => ({
		key: m.key,
		name: markerText(m, locale).name,
		unit: m.unit,
	}));

export const markerCatalogue = catalogueIn("en");

/** The catalogue as the reader's prompt lists it: `key — Name (unit)`. */
export const catalogueLines = () =>
	markers.map((m) => `${m.key} — ${m.name} (${m.unit})`).join("\n");

/**
 * A member's own markers (an analyte the catalogue doesn't know, tracked
 * once a person confirmed its name) have keys `x-<slug>`, never a
 * catalogue key's shape.
 */
export const CUSTOM_PREFIX = "x-";

export const isCustomMarker = (key: string) => key.startsWith(CUSTOM_PREFIX);

/**
 * The key of a member's own marker named `name`: "Lipase" → `x-lipase`,
 * "Anti-TPO (Ac)" → `x-anti-tpo-ac`. Null when nothing of the name is left
 * (no letters or digits a-z, 0-9 once accents go).
 */
export function customMarkerKey(name: string): string | null {
	const slug = name
		.normalize("NFD")
		.replace(/[̀-ͯ]/g, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 60)
		.replace(/-+$/, "");
	return slug ? `${CUSTOM_PREFIX}${slug}` : null;
}

/**
 * A label as compared: no accents, lowercase, punctuation as spaces.
 * "LDL-Cholestérol (calculé)" → "ldl cholesterol calcule".
 */
export function normaliseLabel(label: string) {
	return label
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]+/gu, " ")
		.trim();
}

const exact = new Map<string, string>();
const patterns: [RegExp, string][] = [];
for (const m of markers)
	for (const a of m.aliases) {
		if (typeof a === "string") exact.set(normaliseLabel(a), m.key);
		else patterns.push([a, m.key]);
	}

/**
 * The catalogue marker a printed label is, or null. Exact aliases first,
 * then without what is in brackets ("Glycémie (à jeun)", "Créatinine
 * (Jaffé)"), then the few patterns.
 */
export function matchMarker(
	label: string,
	unit: string | null = null,
): string | null {
	// French reports print initials with dots: "V.G.M", "T.C.M.H", "TSH u.s".
	const undotted = label.replace(/(?<=\p{L})\.(?=\p{L})/gu, "");
	const bare = (l: string) => l.replace(/\([^)]*\)|\[[^\]]*\]/g, " ");
	const tries = [
		normaliseLabel(label),
		normaliseLabel(bare(label)),
		normaliseLabel(undotted),
		normaliseLabel(bare(undotted)),
	];
	const key = share(find(tries), unit);
	return key;
}

function find(tries: string[]): string | null {
	for (const t of tries) {
		const key = exact.get(t);
		if (key) return key;
	}
	for (const t of tries)
		for (const [re, key] of patterns) if (re.test(t)) return key;
	return null;
}

/**
 * A result in % is a share. A white cell type in % is its own marker; any
 * other marker not measured in % is no match: "Albumine 69,3 %" of an
 * electrophoresis is not albumin in g/L.
 */
export function share(key: string | null, unit: string | null) {
	if (!key || unit === null || normaliseUnit(unit) !== "%") return key;
	if (byKey.has(`${key}-pct`)) return `${key}-pct`;
	return byKey.get(key)?.conversions["%"] ? key : null;
}

const superscripts: Record<string, string> = {
	"⁰": "0",
	"¹": "1",
	"²": "2",
	"³": "3",
	"⁴": "4",
	"⁵": "5",
	"⁶": "6",
	"⁷": "7",
	"⁸": "8",
	"⁹": "9",
};

/**
 * A unit as compared: "µmol/L", "umol/l" and "μmol / L" are one unit;
 * "x10^9/L", "10*9/L" and "10⁹/L" too.
 */
export function normaliseUnit(unit: string) {
	return unit
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.trim()
		.toLowerCase()
		.replace(
			/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g,
			(run) => `^${[...run].map((c) => superscripts[c]).join("")}`,
		)
		.replace(/\s+/g, "")
		.replace(/[µμ]/g, "u")
		.replace(/mcg/g, "ug")
		.replace(/^x/, "")
		.replace(/10[*e]/g, "10^")
		.replace(/\^+/g, "^")
		.replace(/m\^?3$/, "m3");
}

/** Four significant digits: a conversion shouldn't print 6.660000000001. */
const round = (v: number) => Number(v.toPrecision(4));

/**
 * A value in the marker's canonical unit, or null when the unit is missing,
 * unknown or not one this marker converts from (a percentage of white cells
 * isn't a count): such a point is never plotted unless a person fixes it.
 */
export function toCanonical(
	key: string,
	value: number,
	unit: string | null,
): { value: number; unit: string } | null {
	if (isCustomMarker(key)) {
		// A member's own marker converts nothing: a value counts in the unit
		// it was printed in, and only when one was printed.
		const printed = unit?.trim();
		return printed && Number.isFinite(value)
			? { value: round(value), unit: printed }
			: null;
	}
	const marker = byKey.get(key);
	if (!marker || !Number.isFinite(value)) return null;
	const printed = unit === null ? "" : normaliseUnit(unit);
	if (printed === "" && marker.unitless)
		return { value: round(value), unit: marker.unit };
	const convert = marker.conversions[printed];
	if (!convert) return null;
	return { value: round(convert(value)), unit: marker.unit };
}
