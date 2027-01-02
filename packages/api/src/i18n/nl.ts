import type { Messages } from ".";

export default {
	auth: {
		signIn: "Inloggen",
		tryAgain: "Opnieuw proberen",
		notSignedIn: "Niet ingelogd",
		badToken: "Ongeldig of verlopen token",
		sendToken: "Stuur een bearer-token mee",
		crossOrigin: "Verzoek vanaf een andere site geweigerd",
		ownerOnly: "Alleen de eigenaar kan dit doen",
		tooMany: "Te veel pogingen. Probeer het later opnieuw.",
		emailAndPassword: "Vul je e-mailadres en wachtwoord in",
		wrongPassword: "E-mailadres of wachtwoord klopt niet",
		inviteGone:
			"Deze uitnodigingslink is al gebruikt, verlopen of ingetrokken.",
		yourName: "Vul je naam in",
		weakPassword: "Kies een wachtwoord van minstens {min, number} tekens",
		taken: "{email} heeft al een account",
		providerDown: "{name} is niet bereikbaar. Probeer het straks opnieuw.",
		expired: "Deze inlogpoging is verlopen. Begin opnieuw.",
		refused: "{name} heeft je niet ingelogd ({error}).",
		unverified:
			"Het antwoord van {name} kon niet worden gecontroleerd. Begin opnieuw.",
		unknownApp: "Deze app is niet geregistreerd bij Tillia.",
		unknownAddress:
			"Deze app wilde je doorsturen naar een adres dat niet is geregistreerd.",
		cantAllow: "Dit verzoek kan niet worden toegestaan",
	},
	errors: {
		notFound: "Niet gevonden",
		tooLarge: "Het bestand is groter dan 10 MB",
	},
	members: {
		email: "Vul een e-mailadres in",
		noInvite: "Deze uitnodiging staat niet meer open",
		notYourself: "De eigenaar kan het eigen account niet verwijderen",
		noMember: "Dit lid bestaat niet",
	},
	integrations: {
		notFound: "Integratie niet gevonden",
		whoopNotSynced:
			"WHOOP wordt geïmporteerd uit een export, niet gesynchroniseerd",
		garminRefused:
			"Garmin weigerde het inloggen: controleer je e-mailadres en wachtwoord",
		garminDown:
			"Garmin is niet bereikbaar of beperkt het inloggen. Probeer het later opnieuw.",
		garminUnavailable: "Garmin is niet beschikbaar op deze server",
		notSaved: "De integratie kon niet worden opgeslagen",
	},
	whoop: {
		sendFile: "Stuur de zip van de export als `file`",
		empty:
			"De export bevat geen dagen of nachten met een score om te importeren",
		fileTooLarge: "{file} is te groot om een export te zijn",
		notZip:
			"Dat bestand is geen zip: upload de .zip van de export zoals je die hebt gedownload",
		notEnglish:
			"{file} heeft niet de kolommen van WHOOP (geen “Cycle start time”): alleen Engelstalige exports kunnen worden gelezen",
		notExport:
			"Geen {cycles} of {sleeps} in deze zip: is het wel de data-export van WHOOP of NOOP?",
	},
	documents: {
		heic: "HEIC-foto's kunnen niet worden gelezen: exporteer de foto als JPEG",
		type: "Je kunt alleen bestanden van het type PDF, JPEG, PNG of WebP uploaden",
		duplicate: "Dit document is al geüpload",
		unknownMarker: "Aan deze bloedwaarde kun je niets toewijzen",
		busy: "Dit document wordt al gelezen",
	},
	reader: {
		none: "Er is geen leesdienst ingesteld",
		unreachable: "De leesdienst is niet bereikbaar ({reason})",
		busy: "De leesdienst is bezet: probeer het later opnieuw",
		status: "De leesdienst antwoordde met {status, number}",
		statusWhy: "De leesdienst antwoordde met {status, number}: {why}",
		notJson: "Het antwoord was geen JSON",
		notReading: "Het antwoord bevatte geen uitgelezen document",
	},
	notifications: {
		noServer: "Deze Tillia heeft geen meldingenserver",
		badTopic: "Een topic bestaat uit 1 tot 64 letters, cijfers, - of _",
		noTopic: "Stel eerst een topic in",
		testTitle: "Testmelding",
		testMessage: "Tillia kan je hier bereiken.",
		notConfigured: "Er is geen ntfy-server ingesteld",
		answered: "De ntfy-server antwoordde met {status, number}",
		unreachable: "De ntfy-server is niet bereikbaar",
	},
	sync: {
		sign_in:
			"{name} accepteert de opgeslagen inloggegevens niet meer. Koppel {name} opnieuw om weer te synchroniseren.",
		rate_limited:
			"{name} beperkt het aantal verzoeken. Tillia probeert het bij de volgende synchronisatie opnieuw.",
		unavailable:
			"{name} was niet bereikbaar of gaf een fout terug. Tillia probeert het bij de volgende synchronisatie opnieuw.",
		incomplete:
			"Een deel van de gegevens van {name} kon niet worden opgehaald. Tillia probeert het bij de volgende synchronisatie opnieuw.",
		not_set_up:
			"{name} is niet meer ingesteld op deze Tillia. Vraag het aan degene die deze Tillia beheert.",
		unexpected:
			"De synchronisatie liep vast op een probleem in Tillia. Degene die deze Tillia beheert, vindt de details in het serverlogboek.",
		needsReconnecting: "{name} moet opnieuw worden gekoppeld",
		failing: "Synchronisatie met {name} mislukt",
		recovered: "{name} synchroniseert weer",
		recoveredMessage: "Er komen weer nieuwe gegevens binnen.",
	},
	flags: {
		restingHr: "hartslag in rust {rise, number} bpm hoger dan gebruikelijk",
		hrv: "HRV {drop, number}% lager dan gebruikelijk",
		breathing:
			"ademhalingsfrequentie {rise, number,::.0} ademh./min hoger dan gebruikelijk",
		load: "trainingsbelasting deze week {ratio, number,::.0}× je gemiddelde over 4 weken",
		hrvNights:
			"HRV lager dan gebruikelijk in {below, number} van de laatste {nights, number} nachten",
	},
	sleep: {
		noNight: "Geen slaap gemeten voor die nacht",
	},
	activities: {
		notFound: "Activiteit niet gevonden",
	},
} satisfies Messages;
