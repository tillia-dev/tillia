import type { Messages } from ".";

export default {
	auth: {
		signIn: "Se connecter",
		tryAgain: "Réessayer",
		notSignedIn: "Tu n'es pas connecté·e",
		badToken: "Jeton invalide ou expiré",
		sendToken: "Envoie un jeton d'accès (bearer)",
		crossOrigin: "Requête venant d'un autre site refusée",
		ownerOnly: "Seul le compte propriétaire peut faire ça",
		tooMany: "Trop de tentatives. Réessaie plus tard.",
		emailAndPassword: "Indique ton e-mail et ton mot de passe",
		wrongPassword: "E-mail ou mot de passe incorrect",
		inviteGone: "Ce lien d'invitation a été utilisé, a expiré ou a été retiré.",
		yourName: "Indique ton nom",
		weakPassword: "Un mot de passe d'au moins {min, number} caractères",
		taken: "{email} a déjà un compte",
		providerDown: "{name} est injoignable. Réessaie bientôt.",
		expired: "Cette connexion a expiré. Recommence.",
		refused: "{name} a refusé la connexion ({error}).",
		unverified: "La réponse de {name} n'a pas pu être vérifiée. Recommence.",
		unknownApp: "Cette application n'est pas enregistrée auprès de tillia.",
		unknownAddress:
			"Cette application veut te renvoyer vers une adresse qu'elle n'a pas enregistrée.",
		cantAllow: "Cette demande ne peut pas être autorisée",
	},
	errors: {
		notFound: "Introuvable",
		tooLarge: "Le fichier dépasse 10 Mo",
	},
	members: {
		email: "Indique une adresse e-mail",
		noInvite: "Cette invitation n'est plus ouverte",
		notYourself: "Le compte propriétaire ne peut pas se supprimer lui-même",
		noMember: "Ce membre n'existe pas",
	},
	integrations: {
		notFound: "Intégration introuvable",
		whoopNotSynced: "WHOOP s'importe depuis un export, sans synchronisation",
		garminRefused:
			"Garmin a refusé la connexion : vérifie l'e-mail et le mot de passe",
		garminDown:
			"Garmin est injoignable ou limite les connexions. Réessaie plus tard.",
		garminUnavailable: "Garmin n'est pas disponible sur ce serveur",
		notSaved: "L'intégration n'a pas pu être enregistrée",
	},
	whoop: {
		sendFile: "Envoie le zip de l'export dans `file`",
		empty: "L'export ne contient ni jour ni sommeil à importer",
		fileTooLarge: "{file} est trop volumineux pour être un export",
		notZip:
			"Ce fichier n'est pas un zip : envoie le .zip de l'export tel qu'il a été téléchargé",
		notEnglish:
			"{file} n'a pas les colonnes de WHOOP (pas de « Cycle start time ») : seuls les exports en anglais peuvent être lus",
		notExport:
			"Ni {cycles} ni {sleeps} dans ce zip : est-ce bien l'export de données de WHOOP ou de NOOP ?",
	},
	documents: {
		heic: "Les photos HEIC ne peuvent pas être lues : exporte la photo en JPEG",
		type: "Seuls les fichiers PDF, JPEG, PNG ou WebP peuvent être ajoutés",
		duplicate: "Ce document est déjà ajouté",
		unknownMarker: "Ce marqueur ne peut pas être associé",
		busy: "La lecture est déjà en cours",
	},
	reader: {
		none: "Aucun service de lecture n'est configuré",
		unreachable: "Le service de lecture est injoignable ({reason})",
		busy: "Le service de lecture est occupé : réessaie plus tard",
		status: "Le service de lecture a répondu {status, number}",
		statusWhy: "Le service de lecture a répondu {status, number} : {why}",
		notJson: "La réponse n'était pas du JSON",
		notReading: "La réponse n'était pas une lecture du document",
	},
	notifications: {
		noServer: "Ce Tillia n'a pas de serveur de notifications",
		badTopic: "Un sujet fait de 1 à 64 lettres, chiffres, - ou _",
		noTopic: "Choisis d'abord un sujet",
		testTitle: "Notification de test",
		testMessage: "Tillia peut te joindre ici.",
		notConfigured: "Aucun serveur ntfy n'est configuré",
		answered: "Le serveur ntfy a répondu {status, number}",
		unreachable: "Le serveur ntfy est injoignable",
	},
	sync: {
		sign_in:
			"{name} n'accepte plus la connexion enregistrée. Reconnecte-le pour reprendre la synchronisation.",
		rate_limited:
			"{name} limite les requêtes. Tillia réessaiera à la prochaine synchronisation.",
		unavailable:
			"{name} est injoignable ou a répondu par une erreur. Tillia réessaiera à la prochaine synchronisation.",
		incomplete:
			"Certaines données de {name} n'ont pas pu être récupérées. Tillia réessaiera à la prochaine synchronisation.",
		not_set_up:
			"{name} n'est plus configuré sur ce Tillia. Demande à la personne qui l'administre.",
		unexpected:
			"La synchronisation a rencontré un problème dans Tillia. La personne qui l'administre trouvera les détails dans le journal du serveur.",
		needsReconnecting: "{name} doit être reconnecté",
		failing: "La synchronisation de {name} échoue",
		recovered: "{name} se synchronise à nouveau",
		recoveredMessage: "Les nouvelles données arrivent à nouveau.",
	},
	flags: {
		restingHr:
			"fréquence cardiaque au repos {rise, number} bpm au-dessus de ton habitude",
		hrv: "VFC {drop, number} % sous ton habitude",
		breathing:
			"fréquence respiratoire {rise, number, ::.0} respirations/min au-dessus de ton habitude",
		load: "charge d'entraînement de la semaine à {ratio, number, ::.0}× ta moyenne sur 4 semaines",
		hrvNights:
			"VFC sous ton habitude {below, number} nuits sur les {nights, number} dernières",
	},
	sleep: {
		noNight: "Aucun sommeil enregistré pour cette nuit",
	},
	activities: {
		notFound: "Activité introuvable",
	},
} satisfies Messages;
