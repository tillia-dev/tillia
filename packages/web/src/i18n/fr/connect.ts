import type { Messages } from "..";

export default {
	title: "Intégrations",
	connect: "Connecter",
	reconnect: "Reconnecter",
	connecting: "Connexion…",
	unofficial: "Non officiel",
	enterGarminEmail: "Saisis ton e-mail Garmin",
	enterPassword: "Saisis ton mot de passe",
	importsHistory:
		"Tillia importe ton historique mois par mois, en commençant par le plus récent, jusqu'à une année sans aucune donnée. Tout se fait en arrière-plan.",
	describe: {
		withings: "Balances connectées, tensiomètres et capteurs de sommeil",
		garmin: "Montres connectées et traqueurs GPS",
		whoop:
			"Données quotidiennes et sommeil depuis un export. Compatible avec NOOP",
	},
	garmin: {
		connectTitle: "Connecter Garmin",
		reconnectTitle: "Reconnecter Garmin",
		connectAbout:
			"Saisis tes identifiants Garmin Connect pour synchroniser tes données.",
		reconnectAbout:
			"Connecte-toi à nouveau, par exemple après avoir changé ton mot de passe Garmin. Utilise le même compte Garmin.",
		unofficialAbout:
			"La connexion se fait avec ton propre compte Garmin, par la bibliothèque communautaire garminconnect et non par une API officielle : elle peut cesser de fonctionner quand Garmin change quelque chose. <a>En savoir plus</a>",
		email: "E-mail",
		emailExample: "ton@email.com",
		password: "Mot de passe",
		keepsData:
			"Tes données sont conservées, et ce qui manque est importé en arrière-plan.",
	},
	whoop: {
		import: "Importer",
		importAgain: "Réimporter",
		importing: "Import en cours…",
		title: "Importer un export WHOOP",
		about:
			"Données quotidiennes (récupération, effort, VFC, fréquence cardiaque au repos, température cutanée) et sommeil, depuis l'export de WHOOP ou celui de NOOP.",
		fromWhoop:
			"Application WHOOP : « App Settings », « Data Export ». WHOOP envoie par e-mail un lien vers un zip.",
		fromNoop: "NOOP : « Settings », « Backup & restore », « Export CSV ».",
		upload:
			"Ajoute le zip tel quel. Tu peux réimporter sans risque : les jours sont mis à jour, jamais comptés deux fois. Les séances et le journal ne sont pas importés. <a>En savoir plus</a>",
		file: "Export (.zip)",
		done: "Terminé",
		imported:
			"Import terminé : {days, plural, one {# jour} other {# jours}} et {sleeps, plural, one {# nuit} other {# nuits}}",
		period: "Du {from} au {to}",
		periodNoop: "Du {from} au {to}, depuis NOOP",
		skipped: "Lignes ignorées ({count, number}) : {reason}",
		reasons: {
			cycleNoDate: "cycle sans date lisible",
			cycleSameDay: "un autre cycle couvre déjà ce jour",
			cycleEmpty: "cycle sans valeurs (pas encore évalué)",
			nap: "sieste (seul le sommeil principal compte comme une nuit)",
			sleepNoTimes: "sommeil sans heures lisibles",
			sleepBackwards: "sommeil qui finit avant de commencer",
			sleepNoStages: "sommeil sans durée des phases",
			sleepShorter: "le plus court de deux sommeils le même jour",
			keptGarmin: "nuit déjà enregistrée depuis Garmin",
		},
	},
	history: {
		label: "Historique",
		note: "Mois par mois, du plus récent au plus ancien, jusqu'à une année sans aucune donnée.",
		start: "Importer l'historique",
		queued: "Import en attente",
		running:
			"Import en cours · {n, plural, one {# mesure} other {# mesures}} pour l'instant",
		runningMonth:
			"Import en cours : {month} · {n, plural, one {# mesure} other {# mesures}} pour l'instant",
		done: "Historique importé · {n, plural, one {# mesure} other {# mesures}}",
		doneOn:
			"Historique importé · {n, plural, one {# mesure} other {# mesures}} · terminé le {date}",
		stopped: "Import interrompu : {error}",
		stoppedUnknown: "Import interrompu : erreur inconnue",
	},
	notSetUp: {
		withingsTitle: "Withings n'est pas configuré ici",
		withingsAction: "Configurer Withings",
		withingsAbout:
			"Les appareils Withings apportent le poids, la tension artérielle et le sommeil. Demande à la personne qui administre ce Tillia de le configurer.",
		garminTitle: "Garmin n'est pas configuré ici",
		garminAction: "Configurer Garmin",
		garminAbout:
			"Une montre Garmin apporte les séances, le sommeil et les données cardiaques. Demande à la personne qui administre ce Tillia de l'activer.",
	},
	list: {
		connected: "Connectées",
		empty: "Aucune intégration connectée",
		add: "Ajouter une source",
	},
	detail: {
		unknown: "Tillia n'a pas de source appelée {vendor}.",
		status: "État",
		connected: "Connecté le",
		lastSynced: "Dernière synchronisation",
		lastNewData: "Dernières données",
		noneYet: "Aucune pour l'instant",
		export: "Export",
		newerExport: "Ajouter un export plus récent",
		reconnect: "Reconnecter {name}",
		reconnectNote:
			"Relance la connexion et conserve tout ce qui vient de {name}.",
		remove: "Retirer {name}",
		removeNote: "Supprime tout ce qui vient de {name}.",
		removeConfirm: "Retirer {name} ? Toutes ses données seront supprimées.",
	},
	sync: {
		needsReconnecting: "À reconnecter",
		failing: "Échec de la synchronisation",
		nameNeedsReconnecting: "{name} est à reconnecter",
		nameFailing: "La synchronisation de {name} échoue",
		notYet: "Pas encore de synchronisation",
		lastSynced: "Synchronisation : {when}",
		lastNewData: "Dernières données : {when}",
		failingSince: "Premier échec : {when}",
		thenLastSynced: "dernière synchronisation : {when}",
		thenLastTried: "dernier essai : {when}",
		today: "aujourd'hui, {time}",
		sinceToday: "aujourd'hui, {time}",
		sinceDate: "le {date}",
		noDataSince: "Aucune nouvelle donnée depuis {since}",
		keepsTrying: "Depuis {since}. Tillia continue d'essayer.",
	},
	alerts: {
		title: "Alertes de synchronisation",
		about:
			"Un message par ntfy quand une synchronisation échoue depuis plus de 24 heures, et un autre quand elle refonctionne. Ils ne contiennent jamais de données de santé.",
		notSetUpTitle: "Les alertes de synchronisation ne sont pas configurées ici",
		notSetUpAction: "Configurer les notifications",
		notSetUpAbout:
			"Demande à la personne qui administre ce Tillia de configurer un serveur de notifications.",
		loadFailed:
			"Impossible de charger les réglages des alertes. Réessaie dans un instant.",
		topicRule: "Utilise 1 à 64 lettres, chiffres, - ou _",
		subscribe:
			"Abonne-toi dans l'application ntfy, sur ce serveur : <b>{server}</b>",
		topicSaved: "Sujet enregistré",
		sendTest: "Envoyer un test",
		changeTopic: "Changer de sujet",
		remove: "Retirer",
		sent: "Envoyé. Regarde dans ton application ntfy.",
		topic: "Sujet ntfy",
		topicHint:
			"Toute personne qui connaît le sujet peut lire les messages : choisis-en un long et aléatoire. Tillia ne l'affichera plus ensuite.",
		saving: "Enregistrement…",
	},
	drawer: {
		import: "Importer",
		question: "Que veux-tu ajouter ?",
		back: "Retour à l'import",
		logDay: "Noter une journée",
		cycle: "Cycle",
		cycleAbout: "Température, flux, glaire cervicale, test LH",
	},
	errors: {
		delete: "Impossible de retirer l'intégration",
		connect: "Échec de la connexion",
		withings: "Impossible de connecter Withings",
		garmin: "Impossible de connecter Garmin",
		startImport: "Impossible de lancer l'import",
		saveTopic: "Impossible d'enregistrer le sujet",
		removeTopic: "Impossible de retirer le sujet",
		sendTest: "Impossible d'envoyer le test",
	},
	onboarding: {
		step: "{n, number} sur {total, number}",
		continue: "Continuer",
		finish: "Aller à l'accueil",
		skip: "Passer pour l'instant",
		optional: "Facultatif",
		saveFailed:
			"Enregistrement impossible. Vérifie que {app} est accessible et réessaie.",
		questions: {
			name: "Quel est ton nom ?",
			birth: "Quelle est ta date de naissance ?",
			sex: "Quel est ton sexe ?",
			body: "Ton poids et ta taille",
			integrations: "Quelles intégrations veux-tu utiliser ?",
			usage: "Veux-tu aider à améliorer Tillia ?",
		},
		name: "Nom",
		nameMissing: "Dis-nous comment t'appeler",
		birthDate: "Date de naissance",
		birthDateHint: "Certaines valeurs de référence dépendent de ton âge.",
		birthDateMissing: "Choisis ta date de naissance",
		birthDateFuture: "Cette date est dans le futur",
		sex: "Sexe",
		sexHint:
			"Sert aux valeurs de référence, comme la masse grasse, et au suivi du cycle.",
		sexMissing: "Choisis une option",
		weight: "Poids",
		weightRange:
			"Le poids doit être compris entre {min, number} et {max, number} kg",
		height: "Taille",
		heightRange:
			"La taille doit être comprise entre {min, number} et {max, number} cm",
		garminNote: "Séances, sommeil et données cardiaques",
		withingsNote: "Poids, tension artérielle et sommeil",
		whoopNote:
			"Récupération, effort et sommeil depuis un export. Compatible avec NOOP",
		connected: "Connecté",
		notListed: "Une autre intégration",
		notListedExample: "Oura, Apple Santé, Polar…",
		notListedHint:
			"Juste pour savoir ce qui est demandé ; rien n'est encore enregistré.",
		notListedMissing: "Laquelle ?",
		notListedLong: "120 caractères maximum",
		alreadyListed: "{name} est déjà dans la liste ci-dessus",
		noopListed:
			"WHOOP accepte les exports NOOP et est déjà dans la liste ci-dessus",
		usageAbout:
			"Si tu acceptes, ce serveur envoie chaque jour un rapport à tillia.dev : sa version et son type de processeur, le nombre approximatif de membres, les fonctionnalités utilisées et les intégrations connectées, sous un identifiant aléatoire. Jamais de données de santé, de noms ni d'adresses.",
		usageDocs: "Ce qui est envoyé, en détail",
		usageYes: "Oui, envoyer le rapport",
		usageNo: "Non, ne pas l'envoyer",
		usageHint:
			"Tu peux changer d'avis dans les Réglages, sous À propos et retours. Un refus y efface aussi ce qui a été envoyé.",
		usageMissing: "Choisis une réponse",
		removeRequest: "Retirer",
		connectName: "Connecter {name}",
		connecting: "Connexion…",
		garminAbout:
			"Connecte-toi avec ton compte Garmin Connect. Tes identifiants sont chiffrés sur ce serveur.",
		garminEmail: "E-mail Garmin",
		garminPassword: "Mot de passe Garmin",
		withingsAbout:
			"La connexion se fait sur le site de Withings, puis tu reviens directement ici.",
		withingsContinue: "Continuer vers Withings",
		whoopAbout:
			"Exporte tes données depuis l'application WHOOP (« App Settings », « Data Export ») ou NOOP (« Settings », « Backup & restore », « Export CSV »), puis choisis le zip tel quel.",
		whoopChoose: "Choisir un export WHOOP ou NOOP (.zip)",
		whoopImporting: "Import de l'export…",
	},
} satisfies Messages["connect"];
