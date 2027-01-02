/**
 * What the server says to a person, in British English: the source every
 * other language translates. ICU messages; a value's name is part of the
 * contract (test/i18n.test.ts checks the translations use the same ones).
 * What only a script or an MCP client reads stays where it is, in English.
 */
export default {
	auth: {
		signIn: "Sign in",
		tryAgain: "Try again",
		notSignedIn: "Not signed in",
		badToken: "Invalid or expired token",
		sendToken: "Send a bearer token",
		crossOrigin: "Cross-origin request refused",
		ownerOnly: "Only the owner can do this",
		tooMany: "Too many attempts. Try again later.",
		emailAndPassword: "Email and password, please",
		wrongPassword: "Wrong email or password",
		inviteGone: "This invite link was used, has expired or was withdrawn.",
		yourName: "Your name, please",
		weakPassword: "A password of at least {min, number} characters",
		taken: "{email} already has an account",
		providerDown: "{name} can't be reached. Try again soon.",
		expired: "This sign-in expired. Start again.",
		refused: "{name} didn't sign you in ({error}).",
		unverified: "{name}'s answer couldn't be verified. Start again.",
		unknownApp: "This app isn't registered with tillia.",
		unknownAddress:
			"This app asked to send you to an address it didn't register.",
		cantAllow: "This request can't be allowed",
	},
	errors: {
		notFound: "Not found",
		tooLarge: "The file is over 10 MB",
	},
	members: {
		email: "An email address, please",
		noInvite: "No such open invite",
		notYourself: "The owner can't remove their own account",
		noMember: "No such member",
	},
	integrations: {
		notFound: "Integration not found",
		whoopNotSynced: "WHOOP is imported from an export, not synced",
		garminRefused: "Garmin refused the sign-in: check the email and password",
		garminDown:
			"Garmin couldn't be reached or is limiting sign-ins. Try again later.",
		garminUnavailable: "Garmin is not available on this server",
		notSaved: "Could not save the integration",
	},
	whoop: {
		sendFile: "Send the export's zip as `file`",
		empty: "The export has no scored days or sleeps to import",
		fileTooLarge: "{file} is too large to be an export",
		notZip:
			"That file isn't a zip: upload the export's .zip as it was downloaded",
		notEnglish:
			"{file} doesn't have WHOOP's columns (no \"Cycle start time\"): only English-language exports can be read",
		notExport:
			"No {cycles} or {sleeps} in this zip: is it WHOOP's or NOOP's data export?",
	},
	documents: {
		heic: "HEIC photos can't be read: export the photo as JPEG",
		type: "Only PDF, JPEG, PNG or WebP files can be uploaded",
		duplicate: "This document is already uploaded",
		unknownMarker: "Not a marker you can map to",
		busy: "It is already being read",
	},
	reader: {
		none: "No reading service is configured",
		unreachable: "The reading service can't be reached ({reason})",
		busy: "The reading service is busy: try again later",
		status: "The reading service said {status, number}",
		statusWhy: "The reading service said {status, number}: {why}",
		notJson: "The answer wasn't JSON",
		notReading: "The answer wasn't a reading of the document",
	},
	notifications: {
		noServer: "This Tillia has no notification server set up",
		badTopic: "A topic is 1 to 64 letters, digits, - or _",
		noTopic: "Set a topic first",
		testTitle: "Test notification",
		testMessage: "Tillia can reach you here.",
		notConfigured: "No ntfy server is configured",
		answered: "The ntfy server answered {status, number}",
		unreachable: "The ntfy server couldn't be reached",
	},
	sync: {
		sign_in:
			"{name} no longer accepts the saved sign-in. Reconnect it to resume syncing.",
		rate_limited:
			"{name} is limiting requests. Tillia tries again at the next sync.",
		unavailable:
			"{name} couldn't be reached or answered with an error. Tillia tries again at the next sync.",
		incomplete:
			"Some of {name}'s data couldn't be fetched. Tillia tries again at the next sync.",
		not_set_up:
			"{name} isn't set up on this Tillia any more. Ask whoever runs it.",
		unexpected:
			"The sync hit a problem in Tillia. Whoever runs it can find the details in the server log.",
		needsReconnecting: "{name} needs reconnecting",
		failing: "{name} sync is failing",
		recovered: "{name} is syncing again",
		recoveredMessage: "New data is coming in again.",
	},
	flags: {
		restingHr: "resting heart rate {rise, number} bpm above your usual",
		hrv: "HRV {drop, number}% below your usual",
		breathing:
			"breathing rate {rise, number, ::.0} breaths/min above your usual",
		load: "training load this week {ratio, number, ::.0}× your 4-week average",
		hrvNights:
			"HRV below your usual on {below, number} of the last {nights, number} nights",
	},
	sleep: {
		noNight: "No sleep recorded for that night",
	},
	activities: {
		notFound: "Activity not found",
	},
} as const;
