/** Sources, their sync and its alerts, importing, and first-run onboarding. */
export default {
	title: "Integrations",
	connect: "Connect",
	reconnect: "Reconnect",
	connecting: "Connecting...",
	unofficial: "Unofficial",
	enterGarminEmail: "Enter your Garmin email",
	enterPassword: "Enter your password",
	importsHistory:
		"We import your history newest first, month by month, until we reach a year with nothing in it. It runs in the background.",
	describe: {
		withings: "Smart scales, blood pressure monitors, and sleep trackers",
		garmin: "GPS fitness trackers and smartwatches",
		whoop: "Daily metrics and sleep from an export. Also works with NOOP",
	},
	garmin: {
		connectTitle: "Connect Garmin",
		reconnectTitle: "Reconnect Garmin",
		connectAbout: "Enter your Garmin Connect credentials to sync your data.",
		reconnectAbout:
			"Sign in again, for example after changing your Garmin password. Use the same Garmin account.",
		unofficialAbout:
			"This uses your own Garmin login through the community garminconnect library, not an official Garmin API, so it can break when Garmin changes things. <a>More about this</a>",
		email: "Email",
		emailExample: "your@email.com",
		password: "Password",
		keepsData:
			"Your data stays, and we import what's missing in the background.",
	},
	whoop: {
		import: "Import",
		importAgain: "Import again",
		importing: "Importing...",
		title: "Import a WHOOP export",
		about:
			"Daily metrics (recovery, strain, HRV, resting heart rate, skin temperature) and sleep, from WHOOP's own export or NOOP's.",
		fromWhoop:
			"WHOOP app: App Settings, Data Export. WHOOP emails a link to a zip.",
		fromNoop: "NOOP: Settings, Backup & restore, Export CSV.",
		upload:
			"Upload the zip as it is. Importing again is safe: days are updated, never doubled. Workouts and the journal aren't imported. <a>More about this</a>",
		file: "Export (.zip)",
		done: "Done",
		imported:
			"{days, plural, one {# day} other {# days}} and {sleeps, plural, one {# sleep} other {# sleeps}} imported",
		period: "{from} to {to}",
		periodNoop: "{from} to {to}, from NOOP",
		skipped: "Skipped {count, number}: {reason}",
		/** Why the server left a row out. */
		reasons: {
			cycleNoDate: "cycle without a readable date",
			cycleSameDay: "another cycle already covers that day",
			cycleEmpty: "cycle without values (not yet scored)",
			nap: "nap (only main sleeps are nights)",
			sleepNoTimes: "sleep without readable times",
			sleepBackwards: "sleep ending before it starts",
			sleepNoStages: "sleep without stage durations",
			sleepShorter: "shorter of two sleeps on one day",
			keptGarmin: "night already stored from Garmin",
		},
	},
	history: {
		label: "History",
		note: "Newest first, month by month, until a year with nothing in it.",
		start: "Import history",
		queued: "Import queued",
		running:
			"Importing · {n, plural, one {# reading} other {# readings}} so far",
		runningMonth:
			"Importing {month} · {n, plural, one {# reading} other {# readings}} so far",
		done: "History imported · {n, plural, one {# reading} other {# readings}}",
		doneOn:
			"History imported · {n, plural, one {# reading} other {# readings}} · finished {date}",
		stopped: "Import stopped: {error}",
		stoppedUnknown: "Import stopped: unknown error",
	},
	notSetUp: {
		withingsTitle: "Withings isn't set up here",
		withingsAction: "Set up Withings",
		withingsAbout:
			"It brings in weight, blood pressure and sleep from Withings devices. Ask whoever runs this Tillia to set it up.",
		garminTitle: "Garmin isn't set up here",
		garminAction: "Set up Garmin",
		garminAbout:
			"It brings in workouts, sleep and heart data from a Garmin watch. Ask whoever runs this Tillia to turn it on.",
	},
	list: {
		connected: "Connected",
		empty: "No integrations connected",
		add: "Add a source",
	},
	detail: {
		unknown: "Tillia has no source called {vendor}.",
		status: "Status",
		/** Beside the date it was connected. */
		connected: "Connected",
		lastSynced: "Last synced",
		lastNewData: "Last new data",
		noneYet: "None yet",
		export: "Export",
		newerExport: "Upload a newer export",
		reconnect: "Reconnect {name}",
		reconnectNote: "Signs in again and keeps everything {name} brought in.",
		remove: "Remove {name}",
		removeNote: "Deletes everything {name} brought in.",
		removeConfirm: "Remove {name}? This deletes all its data.",
	},
	sync: {
		needsReconnecting: "Needs reconnecting",
		failing: "Sync failing",
		nameNeedsReconnecting: "{name} needs reconnecting",
		nameFailing: "{name} sync is failing",
		notYet: "Not synced yet",
		/** `when` is a date, or `today` below. */
		lastSynced: "Last synced {when}",
		lastNewData: "Last new data {when}",
		failingSince: "Failing since {when}",
		/** These two follow another part and a "·". */
		thenLastSynced: "last synced {when}",
		thenLastTried: "last tried {when}",
		today: "today, {time}",
		/** What goes in `since` below: a time today, or an earlier day. */
		sinceToday: "{time} today",
		sinceDate: "{date}",
		noDataSince: "No new data since {since}",
		keepsTrying: "Since {since}. Tillia keeps trying.",
	},
	alerts: {
		title: "Sync alerts",
		about:
			"One message through ntfy when a sync keeps failing (after 24 hours) and one when it works again. They never contain health data.",
		notSetUpTitle: "Sync alerts aren't set up here",
		notSetUpAction: "Set up notifications",
		notSetUpAbout:
			"Ask whoever runs this Tillia to set up a notification server.",
		loadFailed: "Couldn't load the alert settings. Try again in a moment.",
		topicRule: "Use 1 to 64 letters, digits, - or _",
		subscribe: "Subscribe in the ntfy app on this server: <b>{server}</b>",
		topicSaved: "Topic saved",
		sendTest: "Send test notification",
		changeTopic: "Change topic",
		remove: "Remove",
		sent: "Sent. Check your ntfy app.",
		topic: "ntfy topic",
		topicHint:
			"Anyone who knows the topic can read the messages, so use a long random one. Tillia never shows it again.",
		saving: "Saving...",
	},
	/** Home's "Import" drawer: what can be added by hand. */
	drawer: {
		import: "Import",
		question: "What would you like to add?",
		back: "Back to Import",
		logDay: "Log a day",
		cycle: "Cycle",
		cycleAbout: "Temperature, flow, mucus, LH test",
	},
	errors: {
		delete: "Failed to delete integration",
		connect: "Failed to connect",
		withings: "Failed to connect Withings",
		garmin: "Failed to connect Garmin",
		startImport: "Failed to start the import",
		saveTopic: "Failed to save the topic",
		removeTopic: "Failed to remove the topic",
		sendTest: "Failed to send the test",
	},
	onboarding: {
		step: "{n, number} of {total, number}",
		continue: "Continue",
		finish: "Go to the dashboard",
		skip: "Skip for now",
		optional: "Optional",
		saveFailed: "Couldn't save that. Check {app} is reachable and try again.",
		questions: {
			name: "What should we call you?",
			birth: "When were you born?",
			sex: "What's your sex?",
			body: "Your weight and height",
			integrations: "Which integrations do you want to use?",
			usage: "Will you help improve Tillia?",
		},
		name: "Name",
		nameMissing: "Tell us what to call you",
		birthDate: "Birth date",
		birthDateHint: "Some reference ranges depend on your age.",
		birthDateMissing: "Pick your birth date",
		birthDateFuture: "That's in the future",
		sex: "Sex",
		sexHint:
			"Used for reference ranges, like body fat, and for cycle tracking.",
		sexMissing: "Pick one",
		weight: "Weight",
		weightRange: "Weight should be between {min, number} and {max, number} kg",
		height: "Height",
		heightRange: "Height should be between {min, number} and {max, number} cm",
		garminNote: "Workouts, sleep and heart data",
		withingsNote: "Weight, blood pressure and sleep",
		whoopNote:
			"Recovery, strain and sleep from an export. Also works with NOOP",
		connected: "Connected",
		notListed: "Integration not listed",
		notListedExample: "Oura, Apple Health, Polar…",
		notListedHint: "Only to see what people want; nothing is saved yet.",
		notListedMissing: "Which one?",
		notListedLong: "Keep it under 120 characters",
		alreadyListed: "{name} is already listed above",
		noopListed: "WHOOP takes NOOP exports and is already listed above",
		removeRequest: "Remove",
		usageAbout:
			"With your yes, this server sends tillia.dev a daily report: its version and CPU type, roughly how many members it has, which features are in use and which integrations are connected, under a random ID. Never health data, names or addresses.",
		usageDocs: "Exactly what it sends",
		usageYes: "Yes, send the report",
		usageNo: "No, don't send it",
		usageHint:
			"You can change this in Settings, under About & feedback. A no there also deletes what was sent.",
		usageMissing: "Pick one",
		connectName: "Connect {name}",
		connecting: "Connecting…",
		garminAbout:
			"Sign in with your Garmin Connect account. It's stored encrypted on this server.",
		garminEmail: "Garmin email",
		garminPassword: "Garmin password",
		withingsAbout:
			"You'll sign in on Withings' site and come straight back here.",
		withingsContinue: "Continue to Withings",
		whoopAbout:
			"Export your data from WHOOP's app (App Settings, Data Export) or NOOP (Settings, Backup & restore, Export CSV), and choose the zip as it is.",
		whoopChoose: "Choose a WHOOP or NOOP export (.zip)",
		whoopImporting: "Importing the export…",
	},
} as const;
