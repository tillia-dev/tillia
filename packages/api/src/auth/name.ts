/**
 * A first name to greet someone by until they set their own (onboarding
 * pre-fills it): the email's local part up to the first `.`, `-` or `_`,
 * capitalised. john.doe@x → John. Falls back to the whole email.
 */
export function nameFromEmail(email: string): string {
	const first = email
		.split("@")[0]
		?.split(/[._-]/)
		.find((part) => part !== "");
	return first ? first.charAt(0).toUpperCase() + first.slice(1) : email;
}
