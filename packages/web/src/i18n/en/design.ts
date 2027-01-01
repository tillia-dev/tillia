/** The new design's shell, home, sleep, metric and all-data pages, and the
 *  words its dates and figures are written with. A "stretch" is several days
 *  picked at once. */
export default {
	/** Dates already written out: "1" and "22 December". */
	stretch: "{start} – {end}",
	/** "Tuesday", "22 December". */
	weekdayDate: "{weekday} {date}",
	/** Along the axis, where there's room for both: "Tue 22". */
	axisDay: "{weekday} {day}",
	/** `n` can have a decimal: "2.5 years". */
	years: "{n, plural, one {# year} other {# years}}",
	ago: {
		days: "{n, plural, one {# day ago} other {# days ago}}",
		months: "{n, plural, one {# month ago} other {# months ago}}",
		years: "{n, plural, one {# year ago} other {# years ago}}",
	},
	/** The day as a title: its weekday is shortened on a phone. */
	dayTitle: "<long>{weekday}</long><short>{weekdayShort}</short> {date}",
	dayTitleYear:
		"<long>{weekday}</long><short>{weekdayShort}</short> {date}<quiet> {year}</quiet>",
	/** An activity without a name. */
	activity: "Activity",
	withUnit: "{value} {unit}",
	places: {
		brand: "Tillia, home",
		/** Six of these share a phone's width: keep them short. */
		dataShort: "Data",
		blood: "Blood tests",
		bloodShort: "Blood",
		account: "Settings, {name}",
	},
	/** Each stored type's lane and page, by its key. */
	names: {
		sleep_score: "Sleep score",
		sleep_quality: "Sleep quality",
		sleep_total_hours: "Asleep",
		sleep_deep_hours: "Deep sleep",
		sleep_light_hours: "Light sleep",
		sleep_rem_hours: "REM sleep",
		sleep_awake_hours: "Awake at night",
		sleep_efficiency: "Sleep efficiency",
		sleep_respiration_avg: "Breathing rate",
		sleep_spo2_avg: "Blood oxygen",
		resting_heart_rate: "Resting heart rate",
		heart_rate: "Heart rate",
		heart_rate_min: "Lowest heart rate",
		heart_rate_avg: "Average heart rate",
		heart_rate_max: "Highest heart rate",
		hrv_last_night_avg: "Heart rate variability",
		hrv_weekly_avg: "HRV weekly average",
		systolic_bp: "Blood pressure",
		diastolic_bp: "Diastolic blood pressure",
		pulse_wave_velocity: "Pulse wave velocity",
		vascular_age: "Vascular age",
		steps: "Steps",
		calories_total: "Calories",
		calories_active: "Active calories",
		calories_resting: "Resting calories",
		intensity_minutes_moderate: "Moderate minutes",
		intensity_minutes_vigorous: "Vigorous minutes",
		vo2_max: "VO2 max",
		run_pace: "Run pace",
		run_grade_adjusted_pace: "Grade adjusted pace",
		run_heart_rate: "Run heart rate",
		run_cadence: "Run cadence",
		run_stride_length: "Stride length",
		run_vertical_oscillation: "Vertical oscillation",
		run_vertical_ratio: "Vertical ratio",
		run_ground_contact_time: "Ground contact time",
		run_power: "Run power",
		recovery_score: "Recovery",
		strain: "Day strain",
		skin_temp: "Skin temperature",
		skin_temp_deviation: "Skin temperature deviation",
		stress_avg: "Average stress",
		body_battery_highest: "Body battery",
		body_battery_lowest: "Body battery lowest",
		body_battery_charged: "Body battery charged",
		body_battery_drained: "Body battery drained",
		weight: "Weight",
		fat_ratio_pct: "Fat ratio",
		fat_mass_weight: "Fat mass weight",
		fat_free_mass: "Fat free mass",
		muscle_mass_pct: "Muscle mass",
		muscle_mass: "Muscle mass",
		bone_mass_pct: "Bone mass",
		bone_mass: "Bone mass",
		visceral_fat: "Visceral fat",
		nerve_health_score_feet: "Nerve health",
		height: "Height",
	},
	/** The note under a lane's figure: one short line. */
	note: {
		/** `change` is signed: "+3". */
		change: "{change} on the {n, number} days before",
		noChange: "No change on the {n, number} days before",
		readings: "{n, plural, one {# reading} other {# readings}}",
		last: "Last {value} on {date}",
		soFar: "So far today",
		usual: "Usual {low}–{high}",
		above: "Above usual {low}–{high}",
		below: "Below usual {low}–{high}",
	},
	home: {
		emptyTitle: "Nothing on the thread yet",
		empty:
			"Connect Garmin or Withings in <settings>Settings</settings>, or add a lab report under <documents>Documents</documents>. Each day will appear here as it's measured.",
		strip: "Your days",
		/** What the member did, each after "You" and joined into a list. */
		did: {
			running: "ran {amount}",
			trail_running: "ran trails for {amount}",
			cycling: "rode {amount}",
			swimming: "swam {amount}",
			strength_training: "lifted for {amount}",
			walking: "walked {amount}",
			other: "trained for {amount}",
		},
		/** `<did></did>` is the list of `did`. */
		slept:
			"You slept <sleep>{hours}</sleep>{clock, select, yes {, {start} to {end}} other {}}{trained, select, yes { and <did></did>} other {}}.",
		noNight:
			"No night recorded.{trained, select, yes { You <did></did>.} other {}}",
		trained: "You <did></did>.",
		/** `signals` is a list: one of `signals`, then any of `signalsInline`. */
		above: "{signals} above your usual range.",
		below: "{signals} below your usual range.",
		within: "Sleep and heart within your usual range.",
		signals: {
			sleep: "Sleep",
			restingHeartRate: "Resting heart rate",
			hrv: "HRV",
		},
		signalsInline: {
			sleep: "sleep",
			restingHeartRate: "resting heart rate",
			hrv: "HRV",
		},
		cyclePhase: "<cycle>Day {n, number} of your cycle</cycle>, {phase}.",
		cycleNext:
			"<cycle>Day {n, number} of your cycle</cycle>, next period expected {date}.",
		sleptStretch:
			"You slept <sleep>{hours} a night</sleep>{change, select, same {, the same as in the {n, number} days before} more {, {gap} more than in the {n, number} days before} less {, {gap} less than in the {n, number} days before} other {}}.",
		trainedStretch:
			"You trained <sport>{n, plural, one {# time} other {# times}}, {hours} in all</sport>, against {before, plural, one {# session} other {# sessions}} before that.",
		notTrained: "You didn't train.",
		toCheck: "{n, plural, one {# result} other {# results}} to check",
	},
	night: {
		strip: "Sleep over time",
		breathing: "Breathing",
		overStretch: "Sleep, {stretch}",
		overNight: "Night to {weekday} {date}",
		none: "No night recorded",
		asleep: "<time>{hours}</time> asleep",
		perNight: "<time>{hours}</time> a night",
		extremes: "The shortest was {low}, the longest {high}.",
		notRecorded:
			"{n, plural, one {# night wasn't recorded.} other {# nights weren't recorded.}}",
		elsewhere: "Drag the chart below to another night.",
		clock: "{start} to {end}.",
		score: "Score {n, number}.",
		longer: "Longer than your usual {low} to {high}.",
		shorter: "Shorter than your usual {low} to {high}.",
		within: "Within your usual {low} to {high}.",
		label: "The night",
		noStages: "No stages for this night.",
		onlyLast: "Only the last night, to {date}",
		stages: {
			awake: "Awake",
			rem: "REM",
			light: "Light",
			deep: "Deep",
		},
		chart:
			"Stages from {start} to {end}{heart, select, yes {, heart rate {low, number} to {high, number}} other {}}",
		heart: "Heart",
		lowest: "Lowest {n, number}",
		/** Beside the finger on the chart: "2:10, deep, 52 bpm". */
		moment:
			"{time}{stage, select, awake {, awake} rem {, REM} light {, light} deep {, deep} other {}}{heart, select, yes {, {bpm, number} bpm} other {}}",
	},
	metric: {
		unknownTitle: "Nothing measured",
		unknown:
			"Nothing by this name has been stored. See <all>everything there is</all>.",
		empty: "Nothing measured yet. It will appear here once it is.",
		sameDays: "On the same days",
		overStretch: "{stretch}, {n, plural, one {# day} other {# days}}",
		noneInStretch: "Nothing measured in this stretch.",
		average: "{mean} on average, from {low} to {high}.",
		same: "The same as in the {n, number} days before.",
		higher: "{gap} higher than in the {n, number} days before.",
		lower: "{gap} lower than in the {n, number} days before.",
		measuredOn: "Measured on {n, number} of {days, number} days.",
		notThisDay:
			"Not measured this day. The last reading before it was {value} on {date}.",
		noneByThisDay: "Nothing measured by this day.",
		soFar: "{value} so far today.",
		above: "{value}, above your usual {low} to {high}.",
		below: "{value}, below your usual {low} to {high}.",
		within: "{value}, within your usual {low} to {high}.",
		reading: "{value}.",
		year: "In the year to here: lowest {low} on {lowDate}, highest {high} on {highDate}.",
		band: "The green band is your usual: where 8 in 10 of the {n, number} days before each one sat.",
		spread: {
			title: "Against the year",
			stillOpen: "Today's total is still building up.",
			noReading: "No reading this day.",
			few: "{n, plural, one {# reading} other {# readings}} in the year to {date}.",
			higherThan:
				"{value} is higher than {percent, number}% of the {n, number} readings in the year to here.",
			chart: "Readings from {low} to {high}",
		},
		weekdays: {
			title: "By day of the week",
			/** `high` and `low` are weekdays: "Monday". */
			about:
				"Highest on {high}s, lowest on {low}s. Bars hold the middle half of the year's readings.",
			chart: "Average by day of the week",
		},
	},
	data: {
		find: "Find a signal",
		count:
			"{n, plural, one {# signal} other {# signals}} on one axis, from {month} to today.",
		/** `areas` is a list of `areas`. */
		missing: "Nothing yet for {areas}.",
		/** Inside a sentence. */
		areas: {
			sleep: "sleep",
			heart: "heart",
			activity: "activity",
			running: "running",
			recovery: "recovery",
			stress: "stress",
			body: "body",
		},
		loadError: "Couldn't load your data; try again.",
		bloodError: "Couldn't load blood markers; try again.",
		strip: "Every signal",
		cycle: "Cycle",
		noMatch: "Nothing called “{find}”.",
		empty: "Nothing measured yet.",
	},
	composition: {
		title: "At the weigh-in on {date}",
		bmi: "Body mass index",
		visceralFat: "Visceral fat",
		fat: "Fat",
		lean: "Lean mass",
		muscle: "Muscle",
		bone: "Bone",
		setProfile:
			"Set your sex and birth date in Settings to see its usual range",
	},
} as const;
