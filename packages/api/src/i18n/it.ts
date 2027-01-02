import type { Messages } from ".";

export default {
	auth: {
		signIn: "Accedi",
		tryAgain: "Riprova",
		notSignedIn: "Accesso richiesto",
		badToken: "Token non valido o scaduto",
		sendToken: "Invia un token di accesso (bearer)",
		crossOrigin: "Richiesta da un altro sito rifiutata",
		ownerOnly: "Può farlo solo l'account proprietario",
		tooMany: "Troppi tentativi. Riprova più tardi.",
		emailAndPassword: "Inserisci e-mail e password",
		wrongPassword: "E-mail o password errata",
		inviteGone:
			"Questo link di invito è già stato usato, è scaduto o è stato ritirato.",
		yourName: "Inserisci il tuo nome",
		weakPassword: "Serve una password di almeno {min, number} caratteri",
		taken: "{email} ha già un account",
		providerDown: "{name} non risponde. Riprova tra poco.",
		expired: "Questo accesso è scaduto. Ricomincia.",
		refused: "{name} ha rifiutato l'accesso ({error}).",
		unverified: "Impossibile verificare la risposta di {name}. Ricomincia.",
		unknownApp: "Questa app non è registrata in Tillia.",
		unknownAddress:
			"Questa app vuole mandarti a un indirizzo che non ha registrato.",
		cantAllow: "Questa richiesta non può essere autorizzata",
	},
	errors: {
		notFound: "Non trovato",
		tooLarge: "Il file supera i 10 MB",
	},
	members: {
		email: "Inserisci un indirizzo e-mail",
		noInvite: "Questo invito non è più aperto",
		notYourself: "L'account proprietario non può rimuovere sé stesso",
		noMember: "Questo membro non esiste",
	},
	integrations: {
		notFound: "Integrazione non trovata",
		whoopNotSynced:
			"WHOOP si importa da un'esportazione, senza sincronizzazione",
		garminRefused:
			"Garmin ha rifiutato l'accesso: controlla l'e-mail e la password",
		garminDown:
			"Garmin non risponde o sta limitando gli accessi. Riprova più tardi.",
		garminUnavailable: "Garmin non è disponibile su questo server",
		notSaved: "Impossibile salvare l'integrazione",
	},
	whoop: {
		sendFile: "Invia lo zip dell'esportazione come `file`",
		empty:
			"L'esportazione non contiene giorni valutati né notti di sonno da importare",
		fileTooLarge: "{file} è troppo grande per essere un'esportazione",
		notZip:
			"Questo file non è uno zip: carica il .zip dell'esportazione così come l'hai scaricato",
		notEnglish:
			"{file} non ha le colonne di WHOOP (manca “Cycle start time”): si possono leggere solo le esportazioni in inglese",
		notExport:
			"In questo zip non ci sono {cycles} né {sleeps}: è l'esportazione dei dati di WHOOP o di NOOP?",
	},
	documents: {
		heic: "Le foto HEIC non si possono leggere: esporta la foto in JPEG",
		type: "Si possono caricare solo file PDF, JPEG, PNG o WebP",
		duplicate: "Questo documento è già stato caricato",
		unknownMarker: "Questo parametro non può essere associato",
		busy: "La lettura è già in corso",
	},
	reader: {
		none: "Nessun servizio di lettura è configurato",
		unreachable: "Il servizio di lettura non è raggiungibile ({reason})",
		busy: "Il servizio di lettura è occupato: riprova più tardi",
		status: "Il servizio di lettura ha risposto {status, number}",
		statusWhy: "Il servizio di lettura ha risposto {status, number}: {why}",
		notJson: "La risposta non era in formato JSON",
		notReading: "La risposta non era una lettura del documento",
	},
	notifications: {
		noServer: "Questo Tillia non ha un server di notifiche",
		badTopic: "Un topic ha da 1 a 64 lettere, cifre, - o _",
		noTopic: "Prima imposta un topic",
		testTitle: "Notifica di prova",
		testMessage: "Tillia può raggiungerti qui.",
		notConfigured: "Nessun server ntfy è configurato",
		answered: "Il server ntfy ha risposto {status, number}",
		unreachable: "Il server ntfy non è raggiungibile",
	},
	sync: {
		sign_in:
			"{name} non accetta più l'accesso salvato. Ricollegalo per riprendere la sincronizzazione.",
		rate_limited:
			"{name} sta limitando le richieste. Tillia riproverà alla prossima sincronizzazione.",
		unavailable:
			"{name} non risponde o ha risposto con un errore. Tillia riproverà alla prossima sincronizzazione.",
		incomplete:
			"Non è stato possibile recuperare alcuni dati di {name}. Tillia riproverà alla prossima sincronizzazione.",
		not_set_up:
			"{name} non è più configurato su questo Tillia. Chiedi a chi lo gestisce.",
		unexpected:
			"La sincronizzazione ha avuto un problema in Tillia. Chi lo gestisce può trovare i dettagli nel log del server.",
		needsReconnecting: "{name} è da ricollegare",
		failing: "La sincronizzazione di {name} non riesce",
		recovered: "{name} ha ripreso a sincronizzarsi",
		recoveredMessage: "I nuovi dati hanno ripreso ad arrivare.",
	},
	flags: {
		restingHr:
			"frequenza cardiaca a riposo {rise, number} bpm sopra il tuo solito",
		hrv: "HRV {drop, number}% sotto il tuo solito",
		breathing:
			"frequenza respiratoria {rise, number,::.0} resp/min sopra il tuo solito",
		load: "carico di allenamento di questa settimana pari a {ratio, number,::.0}× la tua media su 4 settimane",
		hrvNights:
			"HRV sotto il tuo solito in {below, number} delle ultime {nights, number} notti",
	},
	sleep: {
		noNight: "Nessun sonno registrato per quella notte",
	},
	activities: {
		notFound: "Attività non trovata",
	},
} satisfies Messages;
