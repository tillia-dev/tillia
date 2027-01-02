import type { Messages } from "..";

export default {
	title: "Integrazioni",
	connect: "Collega",
	reconnect: "Ricollega",
	connecting: "Collegamento…",
	unofficial: "Non ufficiale",
	enterGarminEmail: "Inserisci la tua e-mail Garmin",
	enterPassword: "Inserisci la tua password",
	importsHistory:
		"Tillia importa il tuo storico mese per mese, dal più recente, finché non trova un anno senza dati. Tutto avviene in background.",
	describe: {
		withings: "Bilance smart, misuratori di pressione e sensori del sonno",
		garmin: "Orologi e fitness tracker con GPS",
		whoop: "Dati giornalieri e sonno da un'esportazione. Anche con NOOP",
	},
	garmin: {
		connectTitle: "Collega Garmin",
		reconnectTitle: "Ricollega Garmin",
		connectAbout:
			"Inserisci le tue credenziali Garmin Connect per sincronizzare i dati.",
		reconnectAbout:
			"Accedi di nuovo, per esempio dopo aver cambiato la password Garmin. Usa lo stesso account Garmin.",
		unofficialAbout:
			"Il collegamento usa il tuo account Garmin tramite la libreria della community garminconnect, non un'API ufficiale di Garmin: può smettere di funzionare quando Garmin cambia qualcosa. <a>Scopri di più</a>",
		email: "E-mail",
		emailExample: "nome@email.com",
		password: "Password",
		keepsData:
			"I tuoi dati restano, e quelli mancanti vengono importati in background.",
	},
	whoop: {
		import: "Importa",
		importAgain: "Importa di nuovo",
		importing: "Importazione…",
		title: "Importa un'esportazione WHOOP",
		about:
			"Dati giornalieri (recupero, sforzo, HRV, frequenza cardiaca a riposo, temperatura cutanea) e sonno, dall'esportazione di WHOOP o da quella di NOOP.",
		fromWhoop:
			"App WHOOP: “App Settings”, “Data Export”. WHOOP ti manda per e-mail un link a uno zip.",
		fromNoop: "NOOP: “Settings”, “Backup & restore”, “Export CSV”.",
		upload:
			"Carica lo zip così com'è. Puoi importarlo di nuovo senza problemi: i giorni si aggiornano, non si duplicano. Gli allenamenti e il diario non vengono importati. <a>Scopri di più</a>",
		file: "Esportazione (.zip)",
		done: "Fatto",
		imported:
			"Importazione completata: {days, plural, one {# giorno} other {# giorni}} e {sleeps, plural, one {# notte} other {# notti}}",
		period: "{from} – {to}",
		periodNoop: "{from} – {to}, da NOOP",
		skipped: "Righe saltate ({count, number}): {reason}",
		reasons: {
			cycleNoDate: "ciclo senza una data leggibile",
			cycleSameDay: "un altro ciclo copre già quel giorno",
			cycleEmpty: "ciclo senza valori (non ancora valutato)",
			nap: "pisolino (conta come notte solo il sonno principale)",
			sleepNoTimes: "sonno senza orari leggibili",
			sleepBackwards: "sonno che finisce prima di iniziare",
			sleepNoStages: "sonno senza la durata delle fasi",
			sleepShorter: "il più breve tra due periodi di sonno dello stesso giorno",
			keptGarmin: "notte già salvata da Garmin",
		},
	},
	history: {
		label: "Storico",
		note: "Mese per mese, dal più recente, fino a un anno senza dati.",
		start: "Importa lo storico",
		queued: "Importazione in coda",
		running:
			"Importazione in corso · {n, plural, one {# misurazione} other {# misurazioni}} finora",
		runningMonth:
			"Importazione in corso: {month} · {n, plural, one {# misurazione} other {# misurazioni}} finora",
		done: "Storico importato · {n, plural, one {# misurazione} other {# misurazioni}}",
		doneOn:
			"Storico importato in data {date} · {n, plural, one {# misurazione} other {# misurazioni}}",
		stopped: "Importazione interrotta: {error}",
		stoppedUnknown: "Importazione interrotta: errore sconosciuto",
	},
	notSetUp: {
		withingsTitle: "Withings non è configurato qui",
		withingsAction: "Configura Withings",
		withingsAbout:
			"Porta qui peso, pressione sanguigna e sonno dai dispositivi Withings. Chiedi a chi gestisce questo Tillia di configurarlo.",
		garminTitle: "Garmin non è configurato qui",
		garminAction: "Configura Garmin",
		garminAbout:
			"Porta qui allenamenti, sonno e dati cardiaci da un orologio Garmin. Chiedi a chi gestisce questo Tillia di attivarlo.",
	},
	list: {
		connected: "Collegate",
		empty: "Nessuna integrazione collegata",
		add: "Aggiungi una fonte",
	},
	detail: {
		unknown: "Tillia non ha una fonte chiamata {vendor}.",
		status: "Stato",
		connected: "Collegamento",
		lastSynced: "Ultima sincronizzazione",
		lastNewData: "Ultimi dati nuovi",
		noneYet: "Ancora nessuno",
		export: "Esportazione",
		newerExport: "Carica un'esportazione più recente",
		reconnect: "Ricollega {name}",
		reconnectNote:
			"Ripete l'accesso e conserva tutto ciò che è arrivato da {name}.",
		remove: "Rimuovi {name}",
		removeNote: "Elimina tutto ciò che è arrivato da {name}.",
		removeConfirm: "Rimuovere {name}? Tutti i suoi dati verranno eliminati.",
	},
	sync: {
		needsReconnecting: "Da ricollegare",
		failing: "Sincronizzazione non riuscita",
		nameNeedsReconnecting: "{name} è da ricollegare",
		nameFailing: "La sincronizzazione di {name} non riesce",
		notYet: "Non ancora sincronizzato",
		lastSynced: "Sincronizzazione: {when}",
		lastNewData: "Ultimi dati nuovi: {when}",
		failingSince: "Primo errore: {when}",
		thenLastSynced: "ultima sincronizzazione: {when}",
		thenLastTried: "ultimo tentativo: {when}",
		today: "oggi, {time}",
		sinceToday: "oggi, {time}",
		sinceDate: "{date}",
		noDataSince: "Non arrivano dati nuovi. Primo errore: {since}",
		keepsTrying: "Primo errore: {since}. Tillia continua a riprovare.",
	},
	alerts: {
		title: "Avvisi di sincronizzazione",
		about:
			"Un messaggio tramite ntfy quando una sincronizzazione continua a non riuscire (dopo 24 ore) e uno quando riprende a funzionare. Non contengono mai dati sulla salute.",
		notSetUpTitle: "Gli avvisi di sincronizzazione non sono configurati qui",
		notSetUpAction: "Configura le notifiche",
		notSetUpAbout:
			"Chiedi a chi gestisce questo Tillia di configurare un server di notifiche.",
		loadFailed:
			"Impossibile caricare le impostazioni degli avvisi. Riprova tra un momento.",
		topicRule: "Usa da 1 a 64 lettere, cifre, - o _",
		subscribe: "Iscriviti nell'app ntfy, su questo server: <b>{server}</b>",
		topicSaved: "Topic salvato",
		sendTest: "Invia notifica di prova",
		changeTopic: "Cambia topic",
		remove: "Rimuovi",
		sent: "Inviata. Controlla l'app ntfy.",
		topic: "Topic ntfy",
		topicHint:
			"Chiunque conosca il topic può leggere i messaggi, quindi usane uno lungo e casuale. Tillia non lo mostrerà più.",
		saving: "Salvataggio…",
	},
	drawer: {
		import: "Importa",
		question: "Cosa vuoi aggiungere?",
		back: "Torna a Importa",
		logDay: "Registra un giorno",
		cycle: "Ciclo",
		cycleAbout: "Temperatura, flusso, muco cervicale, test LH",
	},
	errors: {
		delete: "Impossibile rimuovere l'integrazione",
		connect: "Collegamento non riuscito",
		withings: "Impossibile collegare Withings",
		garmin: "Impossibile collegare Garmin",
		startImport: "Impossibile avviare l'importazione",
		saveTopic: "Impossibile salvare il topic",
		removeTopic: "Impossibile rimuovere il topic",
		sendTest: "Impossibile inviare la prova",
	},
	onboarding: {
		step: "{n, number} di {total, number}",
		continue: "Continua",
		finish: "Vai alla Home",
		skip: "Salta per ora",
		optional: "Facoltativo",
		saveFailed:
			"Salvataggio non riuscito. Controlla che {app} sia raggiungibile e riprova.",
		questions: {
			name: "Come ti chiami?",
			birth: "Qual è la tua data di nascita?",
			sex: "Qual è il tuo sesso?",
			body: "Il tuo peso e la tua altezza",
			integrations: "Quali integrazioni vuoi usare?",
		},
		name: "Nome",
		nameMissing: "Dicci come chiamarti",
		birthDate: "Data di nascita",
		birthDateHint: "Alcuni intervalli di riferimento dipendono dall'età.",
		birthDateMissing: "Scegli la tua data di nascita",
		birthDateFuture: "Questa data è nel futuro",
		sex: "Sesso",
		sexHint:
			"Serve per gli intervalli di riferimento, come quello del grasso corporeo, e per il monitoraggio del ciclo.",
		sexMissing: "Scegli un'opzione",
		weight: "Peso",
		weightRange:
			"Il peso deve essere compreso tra {min, number} e {max, number} kg",
		height: "Altezza",
		heightRange:
			"L'altezza deve essere compresa tra {min, number} e {max, number} cm",
		garminNote: "Allenamenti, sonno e dati cardiaci",
		withingsNote: "Peso, pressione sanguigna e sonno",
		whoopNote: "Recupero, sforzo e sonno da un'esportazione. Anche con NOOP",
		connected: "Collegato",
		notListed: "Un'altra integrazione",
		notListedExample: "Oura, Apple Health, Polar…",
		notListedHint:
			"Solo per capire cosa interessa; per ora non viene salvato nulla.",
		notListedMissing: "Quale?",
		notListedLong: "Massimo 120 caratteri",
		alreadyListed: "{name} è già nell'elenco qui sopra",
		noopListed:
			"WHOOP accetta le esportazioni di NOOP ed è già nell'elenco qui sopra",
		removeRequest: "Rimuovi",
		connectName: "Collega {name}",
		connecting: "Collegamento…",
		garminAbout:
			"Accedi con il tuo account Garmin Connect. Le credenziali vengono salvate cifrate su questo server.",
		garminEmail: "E-mail Garmin",
		garminPassword: "Password Garmin",
		withingsAbout:
			"Farai l'accesso sul sito di Withings e tornerai subito qui.",
		withingsContinue: "Continua su Withings",
		whoopAbout:
			"Esporta i tuoi dati dall'app WHOOP (“App Settings”, “Data Export”) o da NOOP (“Settings”, “Backup & restore”, “Export CSV”) e scegli lo zip così com'è.",
		whoopChoose: "Scegli un'esportazione WHOOP o NOOP (.zip)",
		whoopImporting: "Importazione in corso…",
	},
} satisfies Messages["connect"];
