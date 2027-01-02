/**
 * The blood markers in Italian, by key (lib/markers.ts holds the English),
 * named as Italian lab reports print them.
 */
export default {
	glucose: {
		name: "Glicemia",
		about:
			"Lo zucchero nel sangue, il principale carburante del corpo; misurata a digiuno, mostra quanto bene il corpo la tiene sotto controllo.",
	},
	hba1c: {
		name: "Emoglobina glicata (HbA1c)",
		about:
			"La quota di emoglobina a cui si è legato dello zucchero: la tua glicemia media degli ultimi due o tre mesi.",
	},
	"total-cholesterol": {
		name: "Colesterolo totale",
		about:
			"Tutto il colesterolo trasportato nel sangue, quello buono e quello cattivo insieme.",
	},
	"ldl-cholesterol": {
		name: "Colesterolo LDL",
		about:
			"Il colesterolo che può accumularsi nelle pareti delle arterie; il principale valore del colesterolo per il rischio cardiovascolare.",
	},
	"hdl-cholesterol": {
		name: "Colesterolo HDL",
		about:
			"Il colesterolo che riporta l'eccesso al fegato; in genere, più è alto, meglio è.",
	},
	"non-hdl-cholesterol": {
		name: "Colesterolo non-HDL",
		about:
			"Il colesterolo totale meno l'HDL: tutte le particelle che possono ostruire le arterie, non solo l'LDL.",
	},
	triglycerides: {
		name: "Trigliceridi",
		about:
			"Grassi del sangue che arrivano dal cibo o sono prodotti dal fegato; aumentano con zuccheri, alcol e un pasto recente.",
	},
	creatinine: {
		name: "Creatinina",
		about:
			"Un prodotto di scarto dei muscoli, eliminato dai reni; aumenta quando i reni filtrano meno (e con più muscoli).",
	},
	egfr: {
		name: "Filtrato glomerulare (eGFR)",
		about:
			"Una stima di quanto sangue filtrano i reni ogni minuto, calcolata da creatinina, età e sesso.",
	},
	"creatinine-clearance": {
		name: "Clearance della creatinina",
		about:
			"La velocità con cui i reni eliminano la creatinina dal sangue: un'altra misura della loro filtrazione.",
	},
	urea: {
		name: "Urea",
		about:
			"Un prodotto di scarto delle proteine, eliminato dai reni; varia con le proteine che mangi, l'idratazione e la funzione renale.",
	},
	"uric-acid": {
		name: "Acido urico",
		about:
			"Un prodotto di scarto delle purine (in carne, frutti di mare, birra); livelli alti possono causare la gotta.",
	},
	sodium: {
		name: "Sodio",
		about:
			"Il sale principale del sangue; riflette l'equilibrio dell'acqua nel corpo più che il sale che mangi.",
	},
	potassium: {
		name: "Potassio",
		about:
			"Un sale che serve a muscoli e cuore per funzionare; i reni lo mantengono in un intervallo ristretto.",
	},
	chloride: {
		name: "Cloro",
		about:
			"Un sale che segue il sodio e aiuta a tenere stabili i liquidi e l'equilibrio acido-base.",
	},
	calcium: {
		name: "Calcio",
		about:
			"Il minerale di ossa e denti, utile anche a muscoli e nervi; PTH e vitamina D lo mantengono stabile.",
	},
	magnesium: {
		name: "Magnesio",
		about:
			"Un minerale che ha un ruolo in muscoli, nervi, sonno ed energia; livelli bassi possono causare crampi e stanchezza.",
	},
	alt: {
		name: "ALT (GPT)",
		about:
			"Un enzima del fegato che passa nel sangue quando le cellule del fegato sono irritate, per esempio da grasso, alcol o un virus.",
	},
	ast: {
		name: "AST (GOT)",
		about:
			"Un enzima del fegato e dei muscoli; aumenta quando il fegato è sotto sforzo e anche dopo un esercizio intenso.",
	},
	ggt: {
		name: "Gamma-GT",
		about:
			"Un enzima del fegato e delle vie biliari; aumenta, tra l'altro, con l'alcol e con alcuni farmaci.",
	},
	alp: {
		name: "Fosfatasi alcalina",
		about:
			"Un enzima delle vie biliari del fegato e delle ossa; aumenta quando la bile scorre male o quando l'osso cresce.",
	},
	bilirubin: {
		name: "Bilirubina totale",
		about:
			"Un pigmento giallo che viene dai globuli rossi vecchi, eliminato dal fegato; livelli un po' alti sono spesso innocui (sindrome di Gilbert).",
	},
	albumin: {
		name: "Albumina",
		about:
			"La principale proteina del sangue, prodotta dal fegato; riflette lo stato nutrizionale e la salute del fegato.",
	},
	"total-protein": {
		name: "Proteine totali",
		about:
			"Tutte le proteine del sangue: l'albumina più gli anticorpi e le altre globuline.",
	},
	"alpha-1-globulin": {
		name: "Alfa-1 globuline",
		about:
			"Proteine come l'alfa-1 antitripsina, misurate con un'elettroforesi delle proteine; aumentano con l'infiammazione.",
	},
	"alpha-2-globulin": {
		name: "Alfa-2 globuline",
		about:
			"Proteine come l'aptoglobina, misurate con un'elettroforesi delle proteine; aumentano con l'infiammazione e calano quando si distruggono globuli rossi.",
	},
	"beta-1-globulin": {
		name: "Beta-1 globuline",
		about:
			"Proteine come la transferrina, misurate con un'elettroforesi delle proteine; variano con le riserve di ferro.",
	},
	"beta-2-globulin": {
		name: "Beta-2 globuline",
		about:
			"Proteine come il complemento, misurate con un'elettroforesi delle proteine.",
	},
	"gamma-globulin": {
		name: "Gamma globuline",
		about:
			"I tuoi anticorpi, misurati con un'elettroforesi delle proteine; aumentano con un'infezione o con l'attività immunitaria.",
	},
	"albumin-globulin-ratio": {
		name: "Rapporto albumina/globuline",
		about:
			"L'albumina divisa per tutte le globuline, da un'elettroforesi delle proteine.",
	},
	crp: {
		name: "Proteina C reattiva (PCR)",
		about:
			"Una proteina che il fegato produce durante un'infiammazione o un'infezione; aumenta in poche ore e cala con la guarigione.",
	},
	esr: {
		name: "VES",
		about:
			"La velocità con cui i globuli rossi si depositano in una provetta; un segno lento e non specifico di infiammazione.",
	},
	hemoglobin: {
		name: "Emoglobina",
		about:
			"La proteina dei globuli rossi che trasporta l'ossigeno; un valore basso può far pensare a un'anemia.",
	},
	hematocrit: {
		name: "Ematocrito",
		about: "La parte del sangue costituita da globuli rossi.",
	},
	"red-blood-cells": {
		name: "Globuli rossi",
		about:
			"Quanti globuli rossi, che trasportano l'ossigeno, ci sono nel sangue.",
	},
	"white-blood-cells": {
		name: "Globuli bianchi",
		about:
			"Quante cellule immunitarie ci sono nel sangue; aumentano con infezioni e infiammazioni.",
	},
	platelets: {
		name: "Piastrine",
		about:
			"Piccoli frammenti di cellule che fanno coagulare il sangue e fermano il sanguinamento.",
	},
	mcv: {
		name: "MCV",
		about:
			"Il volume medio dei globuli rossi; se sono piccoli può far pensare a poco ferro, se sono grandi a poca B12 o pochi folati.",
	},
	mch: {
		name: "MCH",
		about: "La quantità media di emoglobina in ogni globulo rosso.",
	},
	mchc: {
		name: "MCHC",
		about: "Quanto è concentrata l'emoglobina dentro i globuli rossi.",
	},
	mpv: {
		name: "MPV",
		about:
			"Il volume medio delle piastrine; quelle più giovani sono più grandi.",
	},
	rdw: {
		name: "RDW",
		about:
			"Quanto variano le dimensioni dei globuli rossi; aumenta presto se mancano ferro o vitamine.",
	},
	neutrophils: {
		name: "Neutrofili",
		about:
			"I globuli bianchi più comuni, i primi a combattere le infezioni batteriche.",
	},
	lymphocytes: {
		name: "Linfociti",
		about: "Globuli bianchi che combattono i virus e producono anticorpi.",
	},
	monocytes: {
		name: "Monociti",
		about:
			"Globuli bianchi che ripuliscono i detriti e combattono le infezioni che durano.",
	},
	eosinophils: {
		name: "Eosinofili",
		about:
			"Globuli bianchi coinvolti nelle allergie e nella lotta ai parassiti.",
	},
	basophils: {
		name: "Basofili",
		about: "I globuli bianchi più rari, coinvolti nelle reazioni allergiche.",
	},
	"neutrophils-pct": {
		name: "Neutrofili (% dei globuli bianchi)",
		about: "La quota di neutrofili tra i tuoi globuli bianchi.",
	},
	"lymphocytes-pct": {
		name: "Linfociti (% dei globuli bianchi)",
		about: "La quota di linfociti tra i tuoi globuli bianchi.",
	},
	"monocytes-pct": {
		name: "Monociti (% dei globuli bianchi)",
		about: "La quota di monociti tra i tuoi globuli bianchi.",
	},
	"eosinophils-pct": {
		name: "Eosinofili (% dei globuli bianchi)",
		about: "La quota di eosinofili tra i tuoi globuli bianchi.",
	},
	"basophils-pct": {
		name: "Basofili (% dei globuli bianchi)",
		about: "La quota di basofili tra i tuoi globuli bianchi.",
	},
	ferritin: {
		name: "Ferritina",
		about:
			"Le tue riserve di ferro; un valore in calo è il primo segno che il ferro scarseggia (aumenta anche con l'infiammazione).",
	},
	iron: {
		name: "Sideremia (ferro)",
		about:
			"Il ferro che circola nel sangue in questo momento; oscilla durante il giorno e con i pasti.",
	},
	transferrin: {
		name: "Transferrina",
		about:
			"La proteina che trasporta il ferro nel sangue; il corpo ne produce di più quando il ferro scarseggia.",
	},
	"transferrin-saturation": {
		name: "Saturazione della transferrina",
		about:
			"Quanto sono pieni i trasportatori del ferro: il ferro disponibile per produrre globuli rossi.",
	},
	"vitamin-d": {
		name: "Vitamina D (25-OH)",
		about:
			"Le tue riserve di vitamina D, prodotta dalla pelle con la luce del sole; serve a ossa, muscoli e difese immunitarie.",
	},
	"vitamin-b12": {
		name: "Vitamina B12",
		about:
			"Una vitamina che serve a globuli rossi e nervi, presente negli alimenti di origine animale.",
	},
	folate: {
		name: "Folati",
		about:
			"Una vitamina del gruppo B che serve a produrre nuove cellule, globuli rossi compresi.",
	},
	pth: {
		name: "Paratormone (PTH)",
		about:
			"L'ormone delle paratiroidi, che mantiene stabile il calcio nel sangue; aumenta quando la vitamina D o il calcio sono bassi.",
	},
	"total-hdl-ratio": {
		name: "Colesterolo totale / HDL",
		about:
			"Il colesterolo totale diviso per l'HDL; più è basso, migliore è l'equilibrio per il rischio cardiovascolare.",
	},
	fib4: {
		name: "FIB-4",
		about:
			"Un punteggio calcolato da età, enzimi del fegato e piastrine che stima il rischio di fibrosi del fegato.",
	},
	tsh: {
		name: "TSH",
		about:
			"Il segnale dell'ipofisi alla tiroide: se è alto può far pensare a una tiroide poco attiva, se è basso a una troppo attiva.",
	},
	"free-t4": {
		name: "T4 libera (FT4)",
		about:
			"Il principale ormone della tiroide, che regola la velocità con cui il corpo brucia energia.",
	},
	"free-t3": {
		name: "T3 libera (FT3)",
		about:
			"La forma attiva dell'ormone della tiroide, prodotta soprattutto a partire dalla T4.",
	},
	insulin: {
		name: "Insulina",
		about:
			"L'ormone che fa entrare lo zucchero nelle cellule; livelli alti a digiuno possono far pensare a una resistenza all'insulina.",
	},
	testosterone: {
		name: "Testosterone",
		about:
			"Il principale ormone sessuale maschile (presente anche nelle donne); influisce su muscoli, energia e libido.",
	},
	cortisol: {
		name: "Cortisolo",
		about:
			"L'ormone dello stress; è più alto al mattino, quindi l'ora del prelievo conta.",
	},
	psa: {
		name: "PSA",
		about:
			"Una proteina prodotta dalla prostata; serve a tenere d'occhio un possibile ingrossamento o malattie della prostata.",
	},
} as Record<string, { name: string; about: string } | undefined>;
