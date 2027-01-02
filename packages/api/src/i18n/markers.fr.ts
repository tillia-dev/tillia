/**
 * The blood markers in French, by key (lib/markers.ts holds the English),
 * named as French lab reports print them.
 */
export default {
	glucose: {
		name: "Glycémie",
		about:
			"Le sucre dans ton sang, principal carburant du corps ; mesuré à jeun, il montre si ta glycémie est bien régulée.",
	},
	hba1c: {
		name: "HbA1c",
		about:
			"La part d'hémoglobine à laquelle du sucre s'est fixé : ta glycémie moyenne des deux à trois derniers mois.",
	},
	"total-cholesterol": {
		name: "Cholestérol total",
		about:
			"Tout le cholestérol transporté dans ton sang, le bon et le mauvais ensemble.",
	},
	"ldl-cholesterol": {
		name: "Cholestérol LDL",
		about:
			"Le cholestérol qui peut s'accumuler dans la paroi des artères ; le principal chiffre du cholestérol pour le risque cardiaque.",
	},
	"hdl-cholesterol": {
		name: "Cholestérol HDL",
		about:
			"Le cholestérol qui ramène l'excès vers le foie ; en général, plus il est élevé, mieux c'est.",
	},
	"non-hdl-cholesterol": {
		name: "Cholestérol non-HDL",
		about:
			"Le cholestérol total moins le HDL : toutes les particules qui peuvent boucher les artères, pas seulement le LDL.",
	},
	triglycerides: {
		name: "Triglycérides",
		about:
			"Des graisses du sang venues de l'alimentation et fabriquées par le foie ; elles montent avec le sucre, l'alcool et un repas récent.",
	},
	creatinine: {
		name: "Créatinine",
		about:
			"Un déchet des muscles, éliminé par les reins ; elle monte quand les reins filtrent moins (et avec plus de muscle).",
	},
	egfr: {
		name: "DFG estimé",
		about:
			"Une estimation du volume de sang que tes reins filtrent chaque minute, calculée à partir de la créatinine, de l'âge et du sexe.",
	},
	"creatinine-clearance": {
		name: "Clairance de la créatinine",
		about:
			"La vitesse à laquelle tes reins éliminent la créatinine du sang : une autre mesure de la filtration des reins.",
	},
	urea: {
		name: "Urée",
		about:
			"Un déchet des protéines, éliminé par les reins ; elle varie avec les protéines mangées, l'hydratation et le fonctionnement des reins.",
	},
	"uric-acid": {
		name: "Acide urique",
		about:
			"Un déchet des purines (viande, fruits de mer, bière) ; un taux élevé peut provoquer la goutte.",
	},
	sodium: {
		name: "Sodium",
		about:
			"Le principal sel de ton sang ; il reflète ton équilibre en eau plus que le sel que tu manges.",
	},
	potassium: {
		name: "Potassium",
		about:
			"Un sel dont tes muscles et ton cœur ont besoin pour fonctionner ; les reins le maintiennent dans une plage étroite.",
	},
	chloride: {
		name: "Chlorures",
		about:
			"Un sel qui suit le sodium et aide à garder stables tes liquides et ton équilibre acide.",
	},
	calcium: {
		name: "Calcium",
		about:
			"Le minéral des os et des dents, utile aussi aux muscles et aux nerfs ; la PTH et la vitamine D le maintiennent stable.",
	},
	magnesium: {
		name: "Magnésium",
		about:
			"Un minéral qui joue sur les muscles, les nerfs, le sommeil et l'énergie ; un taux bas peut causer crampes et fatigue.",
	},
	alt: {
		name: "ALAT (TGP)",
		about:
			"Une enzyme du foie qui passe dans le sang quand ses cellules sont irritées, par exemple par la graisse, l'alcool ou un virus.",
	},
	ast: {
		name: "ASAT (TGO)",
		about:
			"Une enzyme du foie et des muscles ; elle monte quand le foie souffre, mais aussi après un effort intense.",
	},
	ggt: {
		name: "Gamma-GT",
		about:
			"Une enzyme du foie et des voies biliaires ; elle monte surtout avec l'alcool et certains médicaments.",
	},
	alp: {
		name: "Phosphatases alcalines",
		about:
			"Une enzyme des voies biliaires du foie et des os ; elle monte quand la bile s'écoule mal ou quand l'os se forme.",
	},
	bilirubin: {
		name: "Bilirubine totale",
		about:
			"Un pigment jaune issu des vieux globules rouges, éliminé par le foie ; un taux un peu élevé est souvent sans gravité (syndrome de Gilbert).",
	},
	albumin: {
		name: "Albumine",
		about:
			"La principale protéine de ton sang, fabriquée par le foie ; elle reflète la nutrition et la santé du foie.",
	},
	"total-protein": {
		name: "Protéines totales",
		about:
			"Toutes les protéines de ton sang : l'albumine, plus les anticorps et les autres globulines.",
	},
	"alpha-1-globulin": {
		name: "Alpha-1-globulines",
		about:
			"Des protéines comme l'alpha-1-antitrypsine, lues sur une électrophorèse des protéines ; elles montent avec l'inflammation.",
	},
	"alpha-2-globulin": {
		name: "Alpha-2-globulines",
		about:
			"Des protéines comme l'haptoglobine, lues sur une électrophorèse des protéines ; elles montent avec l'inflammation et baissent quand des globules rouges sont détruits.",
	},
	"beta-1-globulin": {
		name: "Bêta-1-globulines",
		about:
			"Des protéines comme la transferrine, lues sur une électrophorèse des protéines ; elles suivent les réserves de fer.",
	},
	"beta-2-globulin": {
		name: "Bêta-2-globulines",
		about:
			"Des protéines comme le complément, lues sur une électrophorèse des protéines.",
	},
	"gamma-globulin": {
		name: "Gammaglobulines",
		about:
			"Tes anticorps, lus sur une électrophorèse des protéines ; ils montent avec une infection ou une activité immunitaire.",
	},
	"albumin-globulin-ratio": {
		name: "Rapport albumine/globulines",
		about:
			"L'albumine divisée par toutes les globulines, d'après une électrophorèse des protéines.",
	},
	crp: {
		name: "CRP",
		about:
			"Une protéine que le foie fabrique lors d'une inflammation ou d'une infection ; elle monte en quelques heures et redescend avec la guérison.",
	},
	esr: {
		name: "Vitesse de sédimentation",
		about:
			"La vitesse à laquelle les globules rouges se déposent dans un tube ; un signe lent et non spécifique d'inflammation.",
	},
	hemoglobin: {
		name: "Hémoglobine",
		about:
			"La protéine des globules rouges qui transporte l'oxygène ; un taux bas évoque une anémie.",
	},
	hematocrit: {
		name: "Hématocrite",
		about: "La part de ton sang constituée de globules rouges.",
	},
	"red-blood-cells": {
		name: "Globules rouges",
		about:
			"Le nombre de globules rouges, qui transportent l'oxygène, dans ton sang.",
	},
	"white-blood-cells": {
		name: "Globules blancs",
		about:
			"Le nombre de cellules immunitaires dans ton sang ; elles augmentent avec une infection ou une inflammation.",
	},
	platelets: {
		name: "Plaquettes",
		about:
			"De petits fragments de cellules qui font coaguler le sang et arrêtent les saignements.",
	},
	mcv: {
		name: "VGM",
		about:
			"La taille moyenne de tes globules rouges ; petite, elle évoque un manque de fer ; grande, un manque de B12 ou de folates.",
	},
	mch: {
		name: "TCMH",
		about: "La quantité moyenne d'hémoglobine dans chaque globule rouge.",
	},
	mchc: {
		name: "CCMH",
		about: "La concentration de l'hémoglobine dans tes globules rouges.",
	},
	mpv: {
		name: "VPM",
		about:
			"La taille moyenne de tes plaquettes ; les plus jeunes sont plus grandes.",
	},
	rdw: {
		name: "IDR",
		about:
			"L'écart de taille entre tes globules rouges ; il s'élargit tôt en cas de manque de fer ou de vitamines.",
	},
	neutrophils: {
		name: "Neutrophiles",
		about:
			"Les globules blancs les plus nombreux, les premiers à combattre les infections bactériennes.",
	},
	lymphocytes: {
		name: "Lymphocytes",
		about:
			"Des globules blancs qui combattent les virus et fabriquent les anticorps.",
	},
	monocytes: {
		name: "Monocytes",
		about:
			"Des globules blancs qui nettoient les débris et combattent les infections qui durent.",
	},
	eosinophils: {
		name: "Éosinophiles",
		about:
			"Des globules blancs qui interviennent dans les allergies et contre les parasites.",
	},
	basophils: {
		name: "Basophiles",
		about:
			"Les globules blancs les plus rares, impliqués dans les réactions allergiques.",
	},
	"neutrophils-pct": {
		name: "Neutrophiles (% des globules blancs)",
		about: "La part de neutrophiles parmi tes globules blancs.",
	},
	"lymphocytes-pct": {
		name: "Lymphocytes (% des globules blancs)",
		about: "La part de lymphocytes parmi tes globules blancs.",
	},
	"monocytes-pct": {
		name: "Monocytes (% des globules blancs)",
		about: "La part de monocytes parmi tes globules blancs.",
	},
	"eosinophils-pct": {
		name: "Éosinophiles (% des globules blancs)",
		about: "La part d'éosinophiles parmi tes globules blancs.",
	},
	"basophils-pct": {
		name: "Basophiles (% des globules blancs)",
		about: "La part de basophiles parmi tes globules blancs.",
	},
	ferritin: {
		name: "Ferritine",
		about:
			"Tes réserves de fer ; le premier signe d'un fer qui baisse (elle monte aussi avec l'inflammation).",
	},
	iron: {
		name: "Fer sérique",
		about:
			"Le fer qui circule dans ton sang à cet instant ; il varie dans la journée et avec les repas.",
	},
	transferrin: {
		name: "Transferrine",
		about:
			"La protéine qui transporte le fer dans le sang ; le corps en fabrique plus quand le fer baisse.",
	},
	"transferrin-saturation": {
		name: "Saturation de la transferrine",
		about:
			"Le taux de remplissage de tes transporteurs de fer : le fer disponible pour fabriquer des globules rouges.",
	},
	"vitamin-d": {
		name: "Vitamine D (25-OH)",
		about:
			"Tes réserves de vitamine D, fabriquée par la peau au soleil ; nécessaire aux os, aux muscles et à l'immunité.",
	},
	"vitamin-b12": {
		name: "Vitamine B12",
		about:
			"Une vitamine nécessaire aux globules rouges et aux nerfs, présente dans les aliments d'origine animale.",
	},
	folate: {
		name: "Folates",
		about:
			"Une vitamine B nécessaire pour fabriquer de nouvelles cellules, dont les globules rouges.",
	},
	pth: {
		name: "PTH",
		about:
			"L'hormone parathyroïdienne, qui garde stable le calcium du sang ; elle monte quand la vitamine D ou le calcium est bas.",
	},
	"total-hdl-ratio": {
		name: "Cholestérol total / HDL",
		about:
			"Le cholestérol total divisé par le HDL ; plus il est bas, meilleur est l'équilibre pour le risque cardiaque.",
	},
	fib4: {
		name: "FIB-4",
		about:
			"Un score calculé à partir de l'âge, des enzymes du foie et des plaquettes, qui estime le risque de fibrose du foie.",
	},
	tsh: {
		name: "TSH",
		about:
			"Le signal de l'hypophyse à la thyroïde : élevée, elle évoque une thyroïde trop lente ; basse, une thyroïde trop active.",
	},
	"free-t4": {
		name: "T4 libre",
		about:
			"La principale hormone thyroïdienne, qui règle la vitesse à laquelle ton corps brûle l'énergie.",
	},
	"free-t3": {
		name: "T3 libre",
		about:
			"La forme active de l'hormone thyroïdienne, fabriquée surtout à partir de la T4.",
	},
	insulin: {
		name: "Insuline",
		about:
			"L'hormone qui fait entrer le sucre dans les cellules ; un taux élevé à jeun évoque une résistance à l'insuline.",
	},
	testosterone: {
		name: "Testostérone",
		about:
			"La principale hormone sexuelle masculine (présente aussi chez les femmes) ; elle agit sur les muscles, l'énergie et la libido.",
	},
	cortisol: {
		name: "Cortisol",
		about:
			"L'hormone du stress ; elle est au plus haut le matin, donc l'heure du prélèvement compte.",
	},
	psa: {
		name: "PSA",
		about:
			"Une protéine fabriquée par la prostate ; elle sert à surveiller une prostate qui grossit ou une maladie de la prostate.",
	},
} as Record<string, { name: string; about: string } | undefined>;
