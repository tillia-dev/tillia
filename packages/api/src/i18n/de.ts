import type { Messages } from ".";

export default {
	auth: {
		signIn: "Anmelden",
		tryAgain: "Erneut versuchen",
		notSignedIn: "Nicht angemeldet",
		badToken: "Token ungültig oder abgelaufen",
		sendToken: "Sende ein Bearer-Token",
		crossOrigin: "Anfrage von einer anderen Website abgelehnt",
		ownerOnly: "Das geht nur mit dem Admin-Konto",
		tooMany: "Zu viele Versuche. Versuch es später noch einmal.",
		emailAndPassword: "Gib E-Mail und Passwort ein",
		wrongPassword: "E-Mail oder Passwort ist falsch",
		inviteGone:
			"Dieser Einladungslink wurde schon benutzt, ist abgelaufen oder wurde zurückgezogen.",
		yourName: "Gib deinen Namen ein",
		weakPassword: "Ein Passwort mit mindestens {min, number} Zeichen",
		taken: "Für {email} gibt es schon ein Konto",
		providerDown: "{name} ist nicht erreichbar. Versuch es bald noch einmal.",
		expired: "Diese Anmeldung ist abgelaufen. Starte neu.",
		refused: "{name} hat die Anmeldung abgelehnt ({error}).",
		unverified:
			"Die Antwort von {name} konnte nicht überprüft werden. Starte neu.",
		unknownApp: "Diese App ist nicht bei Tillia registriert.",
		unknownAddress:
			"Diese App wollte dich an eine Adresse schicken, die sie nicht registriert hat.",
		cantAllow: "Diese Anfrage kann nicht erlaubt werden",
	},
	errors: {
		notFound: "Nicht gefunden",
		tooLarge: "Die Datei ist größer als 10 MB",
	},
	members: {
		email: "Gib eine E-Mail-Adresse ein",
		noInvite: "Diese Einladung ist nicht mehr offen",
		notYourself: "Das Admin-Konto kann sich nicht selbst entfernen",
		noMember: "Dieses Mitglied gibt es nicht",
	},
	integrations: {
		notFound: "Integration nicht gefunden",
		whoopNotSynced:
			"WHOOP wird aus einem Export importiert, nicht synchronisiert",
		garminRefused:
			"Garmin hat die Anmeldung abgelehnt: Prüf E-Mail und Passwort",
		garminDown:
			"Garmin ist nicht erreichbar oder begrenzt die Anmeldungen. Versuch es später noch einmal.",
		garminUnavailable: "Garmin ist auf diesem Server nicht verfügbar",
		notSaved: "Die Integration konnte nicht gespeichert werden",
	},
	whoop: {
		sendFile: "Sende das Zip des Exports als `file`",
		empty: "Der Export enthält keine ausgewerteten Tage oder Nächte",
		fileTooLarge: "{file} ist zu groß für einen Export",
		notZip:
			"Diese Datei ist kein Zip: Lade das .zip des Exports so hoch, wie du es heruntergeladen hast",
		notEnglish:
			"{file} hat nicht die Spalten von WHOOP (kein „Cycle start time“): Nur englischsprachige Exporte können gelesen werden",
		notExport:
			"Weder {cycles} noch {sleeps} in diesem Zip: Ist es der Datenexport von WHOOP oder NOOP?",
	},
	documents: {
		heic: "HEIC-Fotos können nicht gelesen werden: Exportiere das Foto als JPEG",
		type: "Nur PDF-, JPEG-, PNG- oder WebP-Dateien können hochgeladen werden",
		duplicate: "Dieses Dokument ist schon hochgeladen",
		unknownMarker: "Diesem Blutwert lässt sich nichts zuordnen",
		busy: "Das Dokument wird schon gelesen",
	},
	reader: {
		none: "Kein Lesedienst eingerichtet",
		unreachable: "Der Lesedienst ist nicht erreichbar ({reason})",
		busy: "Der Lesedienst ist ausgelastet: Versuch es später noch einmal",
		status: "Der Lesedienst hat mit {status, number} geantwortet",
		statusWhy: "Der Lesedienst hat mit {status, number} geantwortet: {why}",
		notJson: "Die Antwort war kein JSON",
		notReading: "Die Antwort passte nicht zum Dokument",
	},
	notifications: {
		noServer: "Für dieses Tillia ist kein Benachrichtigungsserver eingerichtet",
		badTopic: "Ein Thema hat 1 bis 64 Buchstaben, Ziffern, - oder _",
		noTopic: "Leg zuerst ein Thema fest",
		testTitle: "Testbenachrichtigung",
		testMessage: "Tillia kann dich hier erreichen.",
		notConfigured: "Kein ntfy-Server eingerichtet",
		answered: "Der ntfy-Server hat mit {status, number} geantwortet",
		unreachable: "Der ntfy-Server ist nicht erreichbar",
	},
	sync: {
		sign_in:
			"{name} akzeptiert die gespeicherte Anmeldung nicht mehr. Verbinde es neu, um weiter zu synchronisieren.",
		rate_limited:
			"{name} begrenzt die Anfragen. Tillia versucht es bei der nächsten Synchronisierung wieder.",
		unavailable:
			"{name} ist nicht erreichbar oder hat mit einem Fehler geantwortet. Tillia versucht es bei der nächsten Synchronisierung wieder.",
		incomplete:
			"Einige Daten von {name} konnten nicht abgerufen werden. Tillia versucht es bei der nächsten Synchronisierung wieder.",
		not_set_up:
			"{name} ist auf diesem Tillia nicht mehr eingerichtet. Frag die Person, die es betreibt.",
		unexpected:
			"Bei der Synchronisierung ist in Tillia ein Problem aufgetreten. Wer dieses Tillia betreibt, findet die Details im Serverprotokoll.",
		needsReconnecting: "{name} muss neu verbunden werden",
		failing: "{name}-Synchronisierung gestört",
		recovered: "{name} synchronisiert wieder",
		recoveredMessage: "Neue Daten kommen wieder an.",
	},
	flags: {
		restingHr: "Ruheherzfrequenz {rise, number} bpm über deinem üblichen Wert",
		hrv: "HFV {drop, number} % unter deinem üblichen Wert",
		breathing:
			"Atemfrequenz {rise, number,::.0} Atemz./min über deinem üblichen Wert",
		load: "Trainingsbelastung diese Woche beim {ratio, number,::.0}-Fachen deines 4-Wochen-Durchschnitts",
		hrvNights:
			"HFV in {below, number} der letzten {nights, number} Nächte unter deinem üblichen Wert",
	},
	sleep: {
		noNight: "Für diese Nacht wurde kein Schlaf aufgezeichnet",
	},
	activities: {
		notFound: "Aktivität nicht gefunden",
	},
} satisfies Messages;
