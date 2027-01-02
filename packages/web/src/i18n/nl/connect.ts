import type { Messages } from "..";

export default {
	title: "Integraties",
	connect: "Koppelen",
	reconnect: "Opnieuw koppelen",
	connecting: "Koppelen…",
	unofficial: "Niet officieel",
	enterGarminEmail: "Vul je Garmin-e-mailadres in",
	enterPassword: "Vul je wachtwoord in",
	importsHistory:
		"We importeren je geschiedenis maand voor maand, de nieuwste eerst, tot we bij een jaar zonder gegevens komen. Dat gebeurt op de achtergrond.",
	describe: {
		withings: "Slimme weegschalen, bloeddrukmeters en slaaptrackers",
		garmin: "Gps-sporthorloges en smartwatches",
		whoop: "Dagwaarden en slaap uit een export. Werkt ook met NOOP",
	},
	garmin: {
		connectTitle: "Garmin koppelen",
		reconnectTitle: "Garmin opnieuw koppelen",
		connectAbout:
			"Vul je inloggegevens van Garmin Connect in om je gegevens te synchroniseren.",
		reconnectAbout:
			"Log opnieuw in, bijvoorbeeld nadat je je Garmin-wachtwoord hebt gewijzigd. Gebruik hetzelfde Garmin-account.",
		unofficialAbout:
			"Dit gebruikt je eigen Garmin-login via garminconnect, een bibliotheek van de community en geen officiële API van Garmin. Het kan dus stukgaan als Garmin iets verandert. <a>Meer hierover</a>",
		email: "E-mail",
		emailExample: "jij@email.nl",
		password: "Wachtwoord",
		keepsData:
			"Je gegevens blijven staan; wat ontbreekt, importeren we op de achtergrond.",
	},
	whoop: {
		import: "Importeren",
		importAgain: "Opnieuw importeren",
		importing: "Importeren…",
		title: "WHOOP-export importeren",
		about:
			"Dagwaarden (herstel, belasting, HRV, hartslag in rust, huidtemperatuur) en slaap, uit de export van WHOOP zelf of die van NOOP.",
		fromWhoop:
			"WHOOP-app: App Settings, Data Export. WHOOP mailt je een link naar een zip.",
		fromNoop: "NOOP: Settings, Backup & restore, Export CSV.",
		upload:
			"Upload de zip zoals hij is. Opnieuw importeren kan geen kwaad: dagen worden bijgewerkt, nooit dubbel geteld. Trainingen en het dagboek worden niet geïmporteerd. <a>Meer hierover</a>",
		file: "Export (.zip)",
		done: "Klaar",
		imported:
			"{days, plural, one {# dag} other {# dagen}} en {sleeps, plural, one {# nacht} other {# nachten}} geïmporteerd",
		period: "{from} t/m {to}",
		periodNoop: "{from} t/m {to}, uit NOOP",
		skipped: "{count, number} overgeslagen: {reason}",
		reasons: {
			cycleNoDate: "cyclus zonder leesbare datum",
			cycleSameDay: "er is al een andere cyclus voor die dag",
			cycleEmpty: "cyclus zonder waarden (nog geen score)",
			nap: "dutje (alleen de hoofdslaap telt als nacht)",
			sleepNoTimes: "slaap zonder leesbare tijden",
			sleepBackwards: "slaap die eindigt voordat hij begint",
			sleepNoStages: "slaap zonder duur per slaapfase",
			sleepShorter: "de kortste van twee keer slapen op één dag",
			keptGarmin: "nacht al opgeslagen vanuit Garmin",
		},
	},
	history: {
		label: "Geschiedenis",
		note: "Maand voor maand, de nieuwste eerst, tot een jaar zonder gegevens.",
		start: "Geschiedenis importeren",
		queued: "Import in wachtrij",
		running:
			"Importeren · {n, plural, one {# meting} other {# metingen}} tot nu toe",
		runningMonth:
			"Import van {month} · {n, plural, one {# meting} other {# metingen}} tot nu toe",
		done: "Geschiedenis geïmporteerd · {n, plural, one {# meting} other {# metingen}}",
		doneOn:
			"Geschiedenis geïmporteerd · {n, plural, one {# meting} other {# metingen}} · klaar op {date}",
		stopped: "Import gestopt: {error}",
		stoppedUnknown: "Import gestopt: onbekende fout",
	},
	notSetUp: {
		withingsTitle: "Withings is hier niet ingesteld",
		withingsAction: "Withings instellen",
		withingsAbout:
			"Hiermee komen gewicht, bloeddruk en slaap van Withings-apparaten binnen. Vraag degene die deze Tillia beheert om het in te stellen.",
		garminTitle: "Garmin is hier niet ingesteld",
		garminAction: "Garmin instellen",
		garminAbout:
			"Hiermee komen trainingen, slaap en hartgegevens van een Garmin-horloge binnen. Vraag degene die deze Tillia beheert om het aan te zetten.",
	},
	list: {
		connected: "Gekoppeld",
		empty: "Geen integraties gekoppeld",
		add: "Bron toevoegen",
	},
	detail: {
		unknown: "Tillia heeft geen bron met de naam {vendor}.",
		status: "Status",
		connected: "Gekoppeld op",
		lastSynced: "Laatst gesynchroniseerd",
		lastNewData: "Laatste nieuwe gegevens",
		noneYet: "Nog geen",
		export: "Export",
		newerExport: "Nieuwere export uploaden",
		reconnect: "{name} opnieuw koppelen",
		reconnectNote:
			"Logt opnieuw in en bewaart alles wat via {name} binnenkwam.",
		remove: "{name} verwijderen",
		removeNote: "Verwijdert alles wat via {name} binnenkwam.",
		removeConfirm:
			"{name} verwijderen? Alle gegevens ervan worden dan ook verwijderd.",
	},
	sync: {
		needsReconnecting: "Opnieuw koppelen nodig",
		failing: "Synchronisatie mislukt",
		nameNeedsReconnecting: "{name} moet opnieuw worden gekoppeld",
		nameFailing: "Synchronisatie met {name} mislukt",
		notYet: "Nog niet gesynchroniseerd",
		lastSynced: "Laatst gesynchroniseerd: {when}",
		lastNewData: "Laatste nieuwe gegevens: {when}",
		failingSince: "Eerste fout: {when}",
		thenLastSynced: "laatst gesynchroniseerd: {when}",
		thenLastTried: "laatste poging: {when}",
		today: "vandaag, {time}",
		sinceToday: "vandaag {time}",
		sinceDate: "{date}",
		noDataSince: "Geen nieuwe gegevens sinds {since}",
		keepsTrying: "Sinds {since}. Tillia blijft het proberen.",
	},
	alerts: {
		title: "Synchronisatiemeldingen",
		about:
			"Eén bericht via ntfy als een synchronisatie blijft mislukken (na 24 uur) en één als het weer werkt. Er staan nooit gezondheidsgegevens in.",
		notSetUpTitle: "Synchronisatiemeldingen zijn hier niet ingesteld",
		notSetUpAction: "Meldingen instellen",
		notSetUpAbout:
			"Vraag degene die deze Tillia beheert om een meldingenserver in te stellen.",
		loadFailed:
			"Kan de instellingen voor meldingen niet laden. Probeer het zo meteen opnieuw.",
		topicRule: "Gebruik 1 tot 64 letters, cijfers, - of _",
		subscribe: "Abonneer je in de ntfy-app op deze server: <b>{server}</b>",
		topicSaved: "Topic opgeslagen",
		sendTest: "Testmelding sturen",
		changeTopic: "Topic wijzigen",
		remove: "Verwijderen",
		sent: "Verstuurd. Kijk in je ntfy-app.",
		topic: "ntfy-topic",
		topicHint:
			"Iedereen die het topic kent, kan de berichten lezen. Kies dus een lang, willekeurig topic. Tillia laat het daarna niet meer zien.",
		saving: "Opslaan…",
	},
	drawer: {
		import: "Importeren",
		question: "Wat wil je toevoegen?",
		back: "Terug naar Importeren",
		logDay: "Dag noteren",
		cycle: "Cyclus",
		cycleAbout: "Temperatuur, bloedverlies, slijm, LH-test",
	},
	errors: {
		delete: "Integratie verwijderen mislukt",
		connect: "Koppelen mislukt",
		withings: "Withings koppelen mislukt",
		garmin: "Garmin koppelen mislukt",
		startImport: "Import starten mislukt",
		saveTopic: "Topic opslaan mislukt",
		removeTopic: "Topic verwijderen mislukt",
		sendTest: "Testmelding sturen mislukt",
	},
	onboarding: {
		step: "{n, number} van {total, number}",
		continue: "Doorgaan",
		finish: "Naar het startscherm",
		skip: "Nu overslaan",
		optional: "Optioneel",
		saveFailed:
			"Opslaan mislukt. Controleer of {app} bereikbaar is en probeer het opnieuw.",
		questions: {
			name: "Hoe mogen we je noemen?",
			birth: "Wanneer ben je geboren?",
			sex: "Wat is je geslacht?",
			body: "Je gewicht en lengte",
			integrations: "Welke integraties wil je gebruiken?",
		},
		name: "Naam",
		nameMissing: "Vertel ons hoe we je mogen noemen",
		birthDate: "Geboortedatum",
		birthDateHint: "Sommige referentiewaarden hangen af van je leeftijd.",
		birthDateMissing: "Kies je geboortedatum",
		birthDateFuture: "Die datum ligt in de toekomst",
		sex: "Geslacht",
		sexHint:
			"Voor referentiewaarden, zoals die voor lichaamsvet, en voor het bijhouden van je cyclus.",
		sexMissing: "Kies een optie",
		weight: "Gewicht",
		weightRange: "Vul een gewicht in tussen {min, number} en {max, number} kg",
		height: "Lengte",
		heightRange: "Vul een lengte in tussen {min, number} en {max, number} cm",
		garminNote: "Trainingen, slaap en hartgegevens",
		withingsNote: "Gewicht, bloeddruk en slaap",
		whoopNote: "Herstel, belasting en slaap uit een export. Werkt ook met NOOP",
		connected: "Gekoppeld",
		notListed: "Andere integratie",
		notListedExample: "Oura, Apple Health, Polar…",
		notListedHint:
			"Alleen om te zien waar vraag naar is; er wordt nog niets opgeslagen.",
		notListedMissing: "Welke?",
		notListedLong: "Houd het onder de 120 tekens",
		alreadyListed: "{name} staat hierboven al in de lijst",
		noopListed:
			"WHOOP werkt ook met NOOP-exports en staat hierboven al in de lijst",
		removeRequest: "Verwijderen",
		connectName: "{name} koppelen",
		connecting: "Koppelen…",
		garminAbout:
			"Log in met je Garmin Connect-account. Je inloggegevens worden versleuteld op deze server bewaard.",
		garminEmail: "Garmin-e-mailadres",
		garminPassword: "Garmin-wachtwoord",
		withingsAbout:
			"Je logt in op de site van Withings en komt daarna meteen hier terug.",
		withingsContinue: "Doorgaan naar Withings",
		whoopAbout:
			"Exporteer je gegevens uit de WHOOP-app (App Settings, Data Export) of uit NOOP (Settings, Backup & restore, Export CSV) en kies de zip zoals hij is.",
		whoopChoose: "WHOOP- of NOOP-export kiezen (.zip)",
		whoopImporting: "Export importeren…",
	},
} satisfies Messages["connect"];
