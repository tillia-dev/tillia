/**
 * The blood markers in German, by key (lib/markers.ts holds the English),
 * named as German lab reports print them.
 */
export default {
	glucose: {
		name: "Glukose",
		about:
			"Der Zucker in deinem Blut, der wichtigste Brennstoff des Körpers; nüchtern gemessen zeigt er, wie gut dein Blutzucker reguliert ist.",
	},
	hba1c: {
		name: "HbA1c",
		about:
			"Der Anteil des Hämoglobins, an dem Zucker haftet: dein durchschnittlicher Blutzucker der letzten zwei bis drei Monate.",
	},
	"total-cholesterol": {
		name: "Gesamtcholesterin",
		about:
			"Das gesamte Cholesterin in deinem Blut, das gute und das schlechte zusammen.",
	},
	"ldl-cholesterol": {
		name: "LDL-Cholesterin",
		about:
			"Das Cholesterin, das sich in den Gefäßwänden ablagern kann; der wichtigste Cholesterinwert für das Herzrisiko.",
	},
	"hdl-cholesterol": {
		name: "HDL-Cholesterin",
		about:
			"Das Cholesterin, das Überschüsse zur Leber zurückbringt; höher ist im Allgemeinen besser.",
	},
	"non-hdl-cholesterol": {
		name: "Non-HDL-Cholesterin",
		about:
			"Gesamtcholesterin minus HDL: alle Teilchen, die Arterien verstopfen können, nicht nur LDL.",
	},
	triglycerides: {
		name: "Triglyceride",
		about:
			"Blutfette aus der Nahrung und aus der Leber; sie steigen durch Zucker, Alkohol und eine Mahlzeit kurz vorher.",
	},
	creatinine: {
		name: "Kreatinin",
		about:
			"Ein Abfallprodukt der Muskeln, das die Nieren ausscheiden; es steigt, wenn die Nieren weniger filtern (und mit mehr Muskelmasse).",
	},
	egfr: {
		name: "eGFR",
		about:
			"Eine Schätzung, wie viel Blut deine Nieren pro Minute filtern, berechnet aus Kreatinin, Alter und Geschlecht.",
	},
	"creatinine-clearance": {
		name: "Kreatinin-Clearance",
		about:
			"Wie schnell deine Nieren Kreatinin aus dem Blut entfernen: ein weiteres Maß für die Filterleistung der Nieren.",
	},
	urea: {
		name: "Harnstoff",
		about:
			"Ein Abfallprodukt von Eiweiß, das die Nieren ausscheiden; er schwankt mit Eiweißzufuhr, Trinkmenge und Nierenfunktion.",
	},
	"uric-acid": {
		name: "Harnsäure",
		about:
			"Ein Abfallprodukt von Purinen (in Fleisch, Meeresfrüchten, Bier); hohe Werte können Gicht verursachen.",
	},
	sodium: {
		name: "Natrium",
		about:
			"Das wichtigste Salz in deinem Blut; es sagt mehr über deinen Wasserhaushalt als darüber, wie viel Salz du isst.",
	},
	potassium: {
		name: "Kalium",
		about:
			"Ein Salz, das Muskeln und Herz zum Arbeiten brauchen; die Nieren halten es in einem engen Bereich.",
	},
	chloride: {
		name: "Chlorid",
		about:
			"Ein Salz, das mit dem Natrium schwankt und hilft, Flüssigkeit und Säurehaushalt stabil zu halten.",
	},
	calcium: {
		name: "Calcium",
		about:
			"Der Mineralstoff von Knochen und Zähnen, den auch Muskeln und Nerven brauchen; PTH und Vitamin D halten ihn stabil.",
	},
	magnesium: {
		name: "Magnesium",
		about:
			"Ein Mineralstoff für Muskeln, Nerven, Schlaf und Energie; niedrige Werte können Krämpfe und Müdigkeit verursachen.",
	},
	alt: {
		name: "GPT (ALT)",
		about:
			"Ein Leberenzym, das ins Blut gelangt, wenn Leberzellen gereizt sind, etwa durch Fett, Alkohol oder ein Virus.",
	},
	ast: {
		name: "GOT (AST)",
		about:
			"Ein Enzym in Leber und Muskeln; es steigt, wenn die Leber belastet ist, aber auch nach hartem Training.",
	},
	ggt: {
		name: "Gamma-GT",
		about:
			"Ein Enzym der Leber und der Gallenwege; es steigt unter anderem durch Alkohol und manche Medikamente.",
	},
	alp: {
		name: "Alkalische Phosphatase",
		about:
			"Ein Enzym aus den Gallenwegen der Leber und aus den Knochen; es steigt, wenn die Galle schlecht abfließt oder Knochen wachsen.",
	},
	bilirubin: {
		name: "Bilirubin gesamt",
		about:
			"Ein gelber Farbstoff aus alten roten Blutkörperchen, den die Leber abbaut; leicht erhöhte Werte sind oft harmlos (Gilbert-Meulengracht-Syndrom).",
	},
	albumin: {
		name: "Albumin",
		about:
			"Das wichtigste Eiweiß in deinem Blut, gebildet in der Leber; es spiegelt Ernährung und Lebergesundheit wider.",
	},
	"total-protein": {
		name: "Gesamteiweiß",
		about:
			"Das gesamte Eiweiß in deinem Blut: Albumin plus die Antikörper und andere Globuline.",
	},
	"alpha-1-globulin": {
		name: "Alpha-1-Globuline",
		about:
			"Eiweiße wie Alpha-1-Antitrypsin, gemessen in der Eiweißelektrophorese; sie steigen bei Entzündungen.",
	},
	"alpha-2-globulin": {
		name: "Alpha-2-Globuline",
		about:
			"Eiweiße wie Haptoglobin, gemessen in der Eiweißelektrophorese; sie steigen bei Entzündungen und sinken, wenn rote Blutkörperchen zerfallen.",
	},
	"beta-1-globulin": {
		name: "Beta-1-Globuline",
		about:
			"Eiweiße wie Transferrin, gemessen in der Eiweißelektrophorese; sie hängen mit den Eisenspeichern zusammen.",
	},
	"beta-2-globulin": {
		name: "Beta-2-Globuline",
		about: "Eiweiße wie das Komplement, gemessen in der Eiweißelektrophorese.",
	},
	"gamma-globulin": {
		name: "Gammaglobuline",
		about:
			"Deine Antikörper, gemessen in der Eiweißelektrophorese; sie steigen bei Infektionen oder wenn das Immunsystem aktiv ist.",
	},
	"albumin-globulin-ratio": {
		name: "Albumin/Globulin-Quotient",
		about:
			"Albumin geteilt durch alle Globuline, aus der Eiweißelektrophorese.",
	},
	crp: {
		name: "CRP",
		about:
			"Ein Eiweiß, das die Leber bei Entzündungen oder Infektionen bildet; es steigt innerhalb von Stunden und sinkt, während du dich erholst.",
	},
	esr: {
		name: "Blutsenkung (BSG)",
		about:
			"Wie schnell rote Blutkörperchen in einem Röhrchen absinken; ein langsames, unspezifisches Zeichen für Entzündungen.",
	},
	hemoglobin: {
		name: "Hämoglobin",
		about:
			"Das Eiweiß in den roten Blutkörperchen, das Sauerstoff transportiert; niedrige Werte können auf eine Blutarmut hindeuten.",
	},
	hematocrit: {
		name: "Hämatokrit",
		about: "Der Anteil der roten Blutkörperchen an deinem Blut.",
	},
	"red-blood-cells": {
		name: "Erythrozyten",
		about:
			"Wie viele rote Blutkörperchen in deinem Blut sind; sie transportieren Sauerstoff.",
	},
	"white-blood-cells": {
		name: "Leukozyten",
		about:
			"Wie viele Immunzellen (weiße Blutkörperchen) in deinem Blut sind; sie nehmen bei Infektionen und Entzündungen zu.",
	},
	platelets: {
		name: "Thrombozyten",
		about:
			"Kleine Zellbruchstücke (Blutplättchen), die das Blut gerinnen lassen und Blutungen stoppen.",
	},
	mcv: {
		name: "MCV",
		about:
			"Die durchschnittliche Größe deiner roten Blutkörperchen; kleine deuten auf wenig Eisen hin, große auf wenig B12 oder Folsäure.",
	},
	mch: {
		name: "MCH",
		about:
			"Die durchschnittliche Menge Hämoglobin in jedem roten Blutkörperchen.",
	},
	mchc: {
		name: "MCHC",
		about:
			"Wie konzentriert das Hämoglobin in deinen roten Blutkörperchen ist.",
	},
	mpv: {
		name: "MPV",
		about:
			"Die durchschnittliche Größe deiner Blutplättchen; jüngere sind größer.",
	},
	rdw: {
		name: "RDW",
		about:
			"Wie unterschiedlich groß deine roten Blutkörperchen sind; die Streuung nimmt bei Eisen- oder Vitaminmangel früh zu.",
	},
	neutrophils: {
		name: "Neutrophile",
		about:
			"Die häufigsten weißen Blutkörperchen; sie bekämpfen bakterielle Infektionen als Erste.",
	},
	lymphocytes: {
		name: "Lymphozyten",
		about: "Weiße Blutkörperchen, die Viren bekämpfen und Antikörper bilden.",
	},
	monocytes: {
		name: "Monozyten",
		about:
			"Weiße Blutkörperchen, die Zellreste beseitigen und länger dauernde Infektionen bekämpfen.",
	},
	eosinophils: {
		name: "Eosinophile",
		about:
			"Weiße Blutkörperchen, die bei Allergien und gegen Parasiten aktiv sind.",
	},
	basophils: {
		name: "Basophile",
		about:
			"Die seltensten weißen Blutkörperchen, beteiligt an allergischen Reaktionen.",
	},
	"neutrophils-pct": {
		name: "Neutrophile (% der Leukozyten)",
		about: "Der Anteil der Neutrophilen an deinen weißen Blutkörperchen.",
	},
	"lymphocytes-pct": {
		name: "Lymphozyten (% der Leukozyten)",
		about: "Der Anteil der Lymphozyten an deinen weißen Blutkörperchen.",
	},
	"monocytes-pct": {
		name: "Monozyten (% der Leukozyten)",
		about: "Der Anteil der Monozyten an deinen weißen Blutkörperchen.",
	},
	"eosinophils-pct": {
		name: "Eosinophile (% der Leukozyten)",
		about: "Der Anteil der Eosinophilen an deinen weißen Blutkörperchen.",
	},
	"basophils-pct": {
		name: "Basophile (% der Leukozyten)",
		about: "Der Anteil der Basophilen an deinen weißen Blutkörperchen.",
	},
	ferritin: {
		name: "Ferritin",
		about:
			"Deine Eisenspeicher; ein niedriger Wert ist das früheste Zeichen dafür, dass Eisen knapp wird (bei Entzündungen steigt er).",
	},
	iron: {
		name: "Eisen",
		about:
			"Das Eisen, das gerade in deinem Blut unterwegs ist; es schwankt über den Tag und mit den Mahlzeiten.",
	},
	transferrin: {
		name: "Transferrin",
		about:
			"Das Eiweiß, das Eisen im Blut transportiert; der Körper bildet mehr davon, wenn Eisen knapp wird.",
	},
	"transferrin-saturation": {
		name: "Transferrinsättigung",
		about:
			"Wie voll deine Eisentransporter sind: wie viel Eisen für neue rote Blutkörperchen verfügbar ist.",
	},
	"vitamin-d": {
		name: "Vitamin D (25-OH)",
		about:
			"Dein Vorrat an Vitamin D, das die Haut mit Sonnenlicht bildet; nötig für Knochen, Muskeln und Immunsystem.",
	},
	"vitamin-b12": {
		name: "Vitamin B12",
		about:
			"Ein Vitamin für rote Blutkörperchen und Nerven, enthalten in tierischen Lebensmitteln.",
	},
	folate: {
		name: "Folsäure",
		about:
			"Ein B-Vitamin, das für neue Zellen nötig ist, auch für rote Blutkörperchen.",
	},
	pth: {
		name: "Parathormon (PTH)",
		about:
			"Das Hormon der Nebenschilddrüsen, das das Calcium im Blut stabil hält; es steigt, wenn Vitamin D oder Calcium niedrig ist.",
	},
	"total-hdl-ratio": {
		name: "Cholesterin/HDL-Quotient",
		about:
			"Gesamtcholesterin geteilt durch HDL; niedriger bedeutet ein besseres Verhältnis für das Herzrisiko.",
	},
	fib4: {
		name: "FIB-4",
		about:
			"Ein Score aus Alter, Leberenzymen und Thrombozyten, der das Risiko einer Lebervernarbung schätzt.",
	},
	tsh: {
		name: "TSH",
		about:
			"Das Signal der Hirnanhangdrüse an die Schilddrüse: Hohe Werte deuten auf eine Unterfunktion hin, niedrige auf eine Überfunktion.",
	},
	"free-t4": {
		name: "Freies T4 (fT4)",
		about:
			"Das wichtigste Schilddrüsenhormon; es bestimmt, wie schnell dein Körper Energie verbrennt.",
	},
	"free-t3": {
		name: "Freies T3 (fT3)",
		about:
			"Die aktive Form des Schilddrüsenhormons, die größtenteils aus T4 entsteht.",
	},
	insulin: {
		name: "Insulin",
		about:
			"Das Hormon, das Zucker in die Zellen bringt; hohe Nüchternwerte deuten auf eine Insulinresistenz hin.",
	},
	testosterone: {
		name: "Testosteron",
		about:
			"Das wichtigste männliche Geschlechtshormon (auch bei Frauen vorhanden); es wirkt auf Muskeln, Energie und Libido.",
	},
	cortisol: {
		name: "Cortisol",
		about:
			"Das Stresshormon; es ist morgens am höchsten, deshalb zählt die Uhrzeit der Blutabnahme.",
	},
	psa: {
		name: "PSA",
		about:
			"Ein Eiweiß aus der Prostata; es dient dazu, eine Vergrößerung oder Erkrankung der Prostata im Blick zu behalten.",
	},
} as Record<string, { name: string; about: string } | undefined>;
