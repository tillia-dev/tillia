/** Home, the area pages behind its score row, and the tables they draw from. */
export default {
	empty:
		"Nothing measured in the past year. Connect Withings or Garmin in Settings, or add a lab report under Documents.",
	noData: "No data",
	percent: "{value}%",
	sections: {
		heart: "Heart & blood",
		blood: "Blood results",
		body: "Body & training",
	},
	allMarkers: "All {n, number} markers",
	balancedRange: "Balanced range",
	/** A reading against the member's last 30 days; `change` is "+8". */
	usual: {
		inLine: "In line with usual",
		change: "{change} vs usual",
		changeUnit: "{change} {unit} vs usual",
	},
	/** A day inside a sentence, after "since". */
	day: {
		today: "today",
		yesterday: "yesterday",
		date: "{date}",
	},
	/** Early warnings: an estimate, never a diagnosis. */
	flags: {
		illness: {
			label: "Possibly run down",
			advice: "Worth taking it easy.",
			/** `signals` is a list; the card gives it its capital. */
			because: "{signals}. Worth taking it easy.",
		},
		strain: {
			label: "Training load is high",
			advice: "Worth an easier day or two.",
			because: "{signals}. Worth an easier day or two.",
		},
	},
	scores: {
		sleep: "Sleep",
		recovery: "Recovery",
		heart: "Heart",
		body: "Body",
		training: "Training",
		points: "pts",
		minutes: "min",
		/** Read out for a card; `ringMeans` is one of `ring` below. */
		card: "{title}: {value} {unit}; the ring shows {ringMeans}",
		cardNoData: "{title}: no data; the ring shows {ringMeans}",
		ring: {
			sleep: "the week's average sleep score, out of 100",
			recovery: "nights with HRV in your balanced range, out of 7",
			heart: "days with a resting heart rate, out of 7",
			body: "weigh-ins this week, out of 7",
			training: "days trained this week, out of 7",
		},
	},
	area: {
		thisWeek: "This week",
		latest: "Latest measurements",
		trend: {
			up: "up on last week",
			down: "down on last week",
			flat: "steady on last week",
		},
	},
	hrv: {
		title: "Heart Rate Variability",
		nightly: "Nightly average",
		below: "Below your balanced range",
		within: "In your balanced range",
		above: "Above your balanced range",
	},
	restingHeartRate: {
		title: "Resting Heart Rate",
		line: "Resting heart rate",
	},
	bloodPressure: "Blood pressure",
	age: {
		title: "Biological age estimate",
		inLine: "In line with your age",
		below:
			"{n, plural, one {# year below your age} other {# years below your age}}",
		above:
			"{n, plural, one {# year above your age} other {# years above your age}}",
		needsTest: "Needs a blood test",
		/** `list` names markers, and maybe `birthDate`. */
		needs: "Needs {list}",
		birthDate: "birth date in Settings",
		/** After the estimate itself: "34.2 years". */
		years: "years",
		dialogTitle: "Biological age (estimate)",
		about:
			"PhenoAge (Levine et al., 2018) from nine blood markers and your age on the day of the test. A research formula, not a diagnosis: one test moves it, so watch the trend across tests.",
		noResult: "No result",
		olderThan: "older than {n, number} months",
		missing: "missing",
	},
	body: {
		title: "Body Composition",
		muscle: "Muscle {value}%",
		fat: "Fat {value}%",
		weight: "Weight",
	},
	training: {
		title: "Training",
		minutes: "Minutes",
		sessions:
			"{n, plural, one {# session in the last 7 days} other {# sessions in the last 7 days}}",
	},
	documents: {
		title: "Documents",
		all: "All documents",
		empty: "Nothing filed yet. Add a lab report or a prescription.",
		toReview: "{n, number} to review",
	},
	timeline: {
		title: "Timeline",
		slept: "Slept",
		sleptFor: "Slept {duration}",
		sleepScore: "Sleep score {n, number}",
		workout: "Workout",
		km: "{value} km",
		minutes: "{n, number} min",
		averageHr: "avg {n, number} bpm",
		weighed: "Weighed {value} kg",
		/** `day` is one of `home.day`. */
		noChange: "No change since {day}",
		change: "{change} kg since {day}",
		toReview: "Results to review",
		results: "{n, plural, one {# result} other {# results}}",
	},
	bloodResults: {
		empty:
			"Add a lab report under Documents and its results show up here, each against the lab's own range.",
	},
	bloodAreas: {
		heart: "Heart",
		metabolism: "Metabolism",
		liver: "Liver",
		kidney: "Kidney",
		hormones: "Thyroid & hormones",
		blood: "Blood & immunity",
		inflammation: "Inflammation",
		nutrients: "Nutrients",
		inRange: "{n, number} of {total, number} in range",
		noRange: "No lab range",
		notRecent: "Not tested recently",
		stale: "Not tested in the last 18 months: {names}",
	},
	/** What to ask a lab for: short names, as a lab writes them. */
	markers: {
		albumin: "Albumin",
		creatinine: "Creatinine",
		glucose: "Glucose",
		crp: "CRP",
		lymphocytes: "Lymphocytes",
		/** The unit of the lymphocytes' share. */
		ofWhiteCells: "% of white cells",
		mcv: "MCV",
		rdw: "RDW",
		alp: "Alkaline phosphatase",
		whiteCells: "White blood cells",
		ldl: "LDL",
		hdl: "HDL",
		triglycerides: "Triglycerides",
		hba1c: "HbA1c",
		ferritin: "Ferritin",
		vitaminD: "Vitamin D",
		vitaminB12: "Vitamin B12",
		tsh: "TSH",
		alt: "ALT",
		haemoglobin: "Haemoglobin",
	},
	bloodTest: {
		time: "Time for a blood test",
		getAge: "Get your biological age",
		needs: "Needs {names}",
		needsMore: "Needs {names} +{n, number}",
		title: "What to test",
		about:
			"{n, plural, one {# marker} other {# markers}} to ask for. Green is current, amber due within two months, red overdue or never tested. Most markers are rechecked yearly, the blood count, kidney and liver every two years, ferritin every nine months, and anything out of range after three.{fasting, select, yes { Ask for a fasting sample: glucose and lipids need it.} other {}}",
		forAge: "For your biological age",
		yearly: "Yearly check-up",
		missing: "Missing",
		/** `date` is a month, or `missing`. */
		outOfRange: "{date} · out of range",
		/** What "Copy list" puts on the clipboard. */
		list: "Blood test: {names}",
		listFasting: "Blood test (fasting): {names}",
		copy: "Copy list",
		copied: "Copied",
		add: "Add results",
	},
	biomarkers: {
		title: "All body biomarkers",
		earlier: "Weigh-in before",
		later: "Weigh-in after",
		bmi: "Body Mass Index",
		visceralFat: "Visceral Fat",
		fat: "Fat Mass",
		lean: "Lean Mass",
		muscle: "Muscle Mass",
		bone: "Bone Mass",
		setProfile: "Set sex and birth date in Settings",
		pastYear: "Your past year",
		low: "Low",
		healthy: "Healthy",
		high: "High",
		belowNormal: "Below normal",
		normal: "Normal",
		aboveNormal: "Above normal",
	},
} as const;
