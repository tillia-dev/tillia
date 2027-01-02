import type { Messages } from "..";

export default {
	title: "Integrationen",
	connect: "Verbinden",
	reconnect: "Neu verbinden",
	connecting: "Wird verbunden…",
	unofficial: "Inoffiziell",
	enterGarminEmail: "Gib deine Garmin-E-Mail ein",
	enterPassword: "Gib dein Passwort ein",
	importsHistory:
		"Tillia importiert deinen Verlauf Monat für Monat, das Neueste zuerst, bis ein Jahr ganz ohne Daten kommt. Das läuft im Hintergrund.",
	describe: {
		withings: "Smarte Waagen, Blutdruckmessgeräte und Schlaftracker",
		garmin: "GPS-Fitnesstracker und Smartwatches",
		whoop: "Tageswerte und Schlaf aus einem Export. Geht auch mit NOOP",
	},
	garmin: {
		connectTitle: "Garmin verbinden",
		reconnectTitle: "Garmin neu verbinden",
		connectAbout:
			"Gib deine Zugangsdaten für Garmin Connect ein, um deine Daten zu synchronisieren.",
		reconnectAbout:
			"Melde dich noch einmal an, zum Beispiel nach einer Änderung deines Garmin-Passworts. Verwende dasselbe Garmin-Konto.",
		unofficialAbout:
			"Die Verbindung nutzt deinen eigenen Garmin-Login über die Community-Bibliothek garminconnect, keine offizielle Garmin-API. Sie kann also ausfallen, wenn Garmin etwas ändert. <a>Mehr dazu</a>",
		email: "E-Mail",
		emailExample: "du@email.com",
		password: "Passwort",
		keepsData:
			"Deine Daten bleiben erhalten, und was fehlt, wird im Hintergrund importiert.",
	},
	whoop: {
		import: "Importieren",
		importAgain: "Erneut importieren",
		importing: "Wird importiert…",
		title: "WHOOP-Export importieren",
		about:
			"Tageswerte (Erholung, Belastung, HFV, Ruheherzfrequenz, Hauttemperatur) und Schlaf, aus dem Export von WHOOP oder NOOP.",
		fromWhoop:
			"WHOOP-App: „App Settings“, „Data Export“. WHOOP schickt dir per E-Mail einen Link zu einem Zip.",
		fromNoop: "NOOP: „Settings“, „Backup & restore“, „Export CSV“.",
		upload:
			"Lade das Zip unverändert hoch. Du kannst es gefahrlos erneut importieren: Tage werden aktualisiert, nie doppelt gezählt. Trainings und Journal werden nicht importiert. <a>Mehr dazu</a>",
		file: "Export (.zip)",
		done: "Fertig",
		imported:
			"{days, plural, one {# Tag} other {# Tage}} und {sleeps, plural, one {# Nacht} other {# Nächte}} importiert",
		period: "{from} bis {to}",
		periodNoop: "{from} bis {to}, aus NOOP",
		skipped: "{count, number} übersprungen: {reason}",
		reasons: {
			cycleNoDate: "Zyklus ohne lesbares Datum",
			cycleSameDay: "Ein anderer Zyklus deckt diesen Tag schon ab",
			cycleEmpty: "Zyklus ohne Werte (noch nicht ausgewertet)",
			nap: "Nickerchen (nur der Hauptschlaf zählt als Nacht)",
			sleepNoTimes: "Schlaf ohne lesbare Zeiten",
			sleepBackwards: "Schlaf, der endet, bevor er beginnt",
			sleepNoStages: "Schlaf ohne Dauer der Phasen",
			sleepShorter: "kürzerer von zwei Schlafeinträgen am selben Tag",
			keptGarmin: "Nacht schon aus Garmin gespeichert",
		},
	},
	history: {
		label: "Verlauf",
		note: "Monat für Monat, das Neueste zuerst, bis ein Jahr ganz ohne Daten kommt.",
		start: "Verlauf importieren",
		queued: "Import wartet",
		running:
			"Import läuft · bisher {n, plural, one {# Messung} other {# Messungen}}",
		runningMonth:
			"{month} wird importiert · bisher {n, plural, one {# Messung} other {# Messungen}}",
		done: "Verlauf importiert · {n, plural, one {# Messung} other {# Messungen}}",
		doneOn:
			"Verlauf importiert · {n, plural, one {# Messung} other {# Messungen}} · fertig am {date}",
		stopped: "Import abgebrochen: {error}",
		stoppedUnknown: "Import abgebrochen: unbekannter Fehler",
	},
	notSetUp: {
		withingsTitle: "Withings ist hier nicht eingerichtet",
		withingsAction: "Withings einrichten",
		withingsAbout:
			"Damit kommen Gewicht, Blutdruck und Schlaf von Withings-Geräten. Bitte die Person, die dieses Tillia betreibt, es einzurichten.",
		garminTitle: "Garmin ist hier nicht eingerichtet",
		garminAction: "Garmin einrichten",
		garminAbout:
			"Damit kommen Trainings, Schlaf und Herzdaten von einer Garmin-Uhr. Bitte die Person, die dieses Tillia betreibt, es einzuschalten.",
	},
	list: {
		connected: "Verbunden",
		empty: "Keine Integrationen verbunden",
		add: "Quelle hinzufügen",
	},
	detail: {
		unknown: "Tillia kennt keine Quelle namens {vendor}.",
		status: "Status",
		connected: "Verbunden seit",
		lastSynced: "Zuletzt synchronisiert",
		lastNewData: "Letzte neue Daten",
		noneYet: "Noch keine",
		export: "Export",
		newerExport: "Neueren Export hochladen",
		reconnect: "{name} neu verbinden",
		reconnectNote: "Meldet dich neu an und behält alles, was von {name} kam.",
		remove: "{name} entfernen",
		removeNote: "Löscht alles, was von {name} kam.",
		removeConfirm: "{name} entfernen? Alle Daten daraus werden gelöscht.",
	},
	sync: {
		needsReconnecting: "Neu verbinden",
		failing: "Synchronisierung gestört",
		nameNeedsReconnecting: "{name} muss neu verbunden werden",
		nameFailing: "{name}-Synchronisierung gestört",
		notYet: "Noch nicht synchronisiert",
		lastSynced: "Synchronisiert: {when}",
		lastNewData: "Letzte neue Daten: {when}",
		failingSince: "Erster Fehler: {when}",
		thenLastSynced: "zuletzt erfolgreich: {when}",
		thenLastTried: "letzter Versuch: {when}",
		today: "heute, {time}",
		sinceToday: "heute um {time}",
		sinceDate: "dem {date}",
		noDataSince: "Keine neuen Daten seit {since}",
		keepsTrying: "Seit {since}, Tillia versucht es weiter.",
	},
	alerts: {
		title: "Hinweise zur Synchronisierung",
		about:
			"Eine Nachricht über ntfy, wenn eine Synchronisierung länger als 24 Stunden fehlschlägt, und eine, wenn sie wieder läuft. Gesundheitsdaten stehen nie darin.",
		notSetUpTitle: "Hinweise zur Synchronisierung sind hier nicht eingerichtet",
		notSetUpAction: "Benachrichtigungen einrichten",
		notSetUpAbout:
			"Bitte die Person, die dieses Tillia betreibt, einen Benachrichtigungsserver einzurichten.",
		loadFailed:
			"Die Einstellungen für Hinweise konnten nicht geladen werden. Versuch es gleich noch einmal.",
		topicRule: "Verwende 1 bis 64 Buchstaben, Ziffern, - oder _",
		subscribe:
			"Abonniere das Thema in der ntfy-App auf diesem Server: <b>{server}</b>",
		topicSaved: "Thema gespeichert",
		sendTest: "Test senden",
		changeTopic: "Thema ändern",
		remove: "Entfernen",
		sent: "Gesendet. Schau in deine ntfy-App.",
		topic: "ntfy-Thema (Topic)",
		topicHint:
			"Wer das Thema kennt, kann die Nachrichten lesen. Nimm also ein langes, zufälliges. Tillia zeigt es danach nicht mehr an.",
		saving: "Wird gespeichert…",
	},
	drawer: {
		import: "Importieren",
		question: "Was möchtest du hinzufügen?",
		back: "Zurück zum Import",
		logDay: "Tag eintragen",
		cycle: "Zyklus",
		cycleAbout: "Temperatur, Blutung, Zervixschleim, LH-Test",
	},
	errors: {
		delete: "Die Integration konnte nicht gelöscht werden",
		connect: "Verbindung fehlgeschlagen",
		withings: "Withings konnte nicht verbunden werden",
		garmin: "Garmin konnte nicht verbunden werden",
		startImport: "Der Import konnte nicht gestartet werden",
		saveTopic: "Das Thema konnte nicht gespeichert werden",
		removeTopic: "Das Thema konnte nicht entfernt werden",
		sendTest: "Der Test konnte nicht gesendet werden",
	},
	onboarding: {
		step: "{n, number} von {total, number}",
		continue: "Weiter",
		finish: "Los geht's",
		skip: "Vorerst überspringen",
		optional: "Optional",
		saveFailed:
			"Das konnte nicht gespeichert werden. Prüf, ob {app} erreichbar ist, und versuch es noch einmal.",
		questions: {
			name: "Wie dürfen wir dich nennen?",
			birth: "Wann bist du geboren?",
			sex: "Welches Geschlecht hast du?",
			body: "Dein Gewicht und deine Größe",
			integrations: "Welche Integrationen möchtest du nutzen?",
		},
		name: "Name",
		nameMissing: "Sag uns, wie wir dich nennen dürfen",
		birthDate: "Geburtsdatum",
		birthDateHint: "Manche Referenzbereiche hängen vom Alter ab.",
		birthDateMissing: "Wähl dein Geburtsdatum",
		birthDateFuture: "Das liegt in der Zukunft",
		sex: "Geschlecht",
		sexHint:
			"Für Referenzbereiche, etwa beim Körperfett, und zum Verfolgen des Zyklus.",
		sexMissing: "Wähl eine Option",
		weight: "Gewicht",
		weightRange:
			"Das Gewicht muss zwischen {min, number} und {max, number} kg liegen",
		height: "Größe",
		heightRange:
			"Die Größe muss zwischen {min, number} und {max, number} cm liegen",
		garminNote: "Trainings, Schlaf und Herzdaten",
		withingsNote: "Gewicht, Blutdruck und Schlaf",
		whoopNote:
			"Erholung, Belastung und Schlaf aus einem Export. Geht auch mit NOOP",
		connected: "Verbunden",
		notListed: "Andere Integration",
		notListedExample: "Oura, Apple Health, Polar…",
		notListedHint:
			"Nur um zu sehen, was gewünscht wird; noch wird nichts gespeichert.",
		notListedMissing: "Welche?",
		notListedLong: "Höchstens 120 Zeichen",
		alreadyListed: "{name} steht schon oben in der Liste",
		noopListed: "WHOOP nimmt NOOP-Exporte an und steht schon oben in der Liste",
		removeRequest: "Entfernen",
		connectName: "{name} verbinden",
		connecting: "Wird verbunden…",
		garminAbout:
			"Melde dich mit deinem Garmin-Connect-Konto an. Die Zugangsdaten werden verschlüsselt auf diesem Server gespeichert.",
		garminEmail: "Garmin-E-Mail",
		garminPassword: "Garmin-Passwort",
		withingsAbout:
			"Du meldest dich auf der Website von Withings an und kommst direkt hierher zurück.",
		withingsContinue: "Weiter zu Withings",
		whoopAbout:
			"Exportiere deine Daten aus der WHOOP-App („App Settings“, „Data Export“) oder aus NOOP („Settings“, „Backup & restore“, „Export CSV“) und wähl das Zip unverändert aus.",
		whoopChoose: "WHOOP- oder NOOP-Export wählen (.zip)",
		whoopImporting: "Export wird importiert…",
	},
} satisfies Messages["connect"];
