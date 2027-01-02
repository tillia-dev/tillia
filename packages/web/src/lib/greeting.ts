import { t } from "@/i18n";

/** Home's title: the time of day, and the member's name once they've given one. */
export function greeting(given: string | null | undefined, hour: number) {
	const name = given?.trim();
	if (hour >= 5 && hour < 12)
		return name
			? t("account.greeting.morningTo", { name })
			: t("account.greeting.morning");
	if (hour >= 12 && hour < 18)
		return name
			? t("account.greeting.afternoonTo", { name })
			: t("account.greeting.afternoon");
	return name
		? t("account.greeting.eveningTo", { name })
		: t("account.greeting.evening");
}
