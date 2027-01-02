import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { meOptions, useSetFeatureFlag } from "@/api/me.query";
import { Group, SettingsPage } from "@/components/settings";
import { Switch } from "@/components/ui/switch";
import { t } from "@/i18n";

export const Route = createFileRoute("/_dash/settings/experimental")({
	component: RouteComponent,
});

/** What a member can try early, for their own account only. */
function RouteComponent() {
	const { data: me } = useQuery(meOptions);
	const set = useSetFeatureFlag();
	// What was just chosen shows at once, not after the profile refetches.
	const on = set.isPending
		? set.variables.enabled
		: (me?.featureFlags.includes("new-design") ?? false);
	return (
		<SettingsPage title={t("account.settings.experimental")}>
			<Group
				note={
					set.isError
						? t("account.couldntSave")
						: t("account.experimental.note")
				}
			>
				<div className="flex items-center justify-between gap-6 px-4 py-3">
					<div className="min-w-0">
						<label htmlFor="new-design" className="text-sm font-medium">
							{t("account.experimental.newDesign")}
						</label>
						<p
							id="new-design-what"
							className="text-sm text-pretty text-muted-foreground"
						>
							{t("account.experimental.newDesignAbout")}
						</p>
					</div>
					<Switch
						id="new-design"
						aria-describedby="new-design-what"
						checked={on}
						disabled={!me || set.isPending}
						onCheckedChange={(enabled) =>
							set.mutate({ flag: "new-design", enabled })
						}
					/>
				</div>
			</Group>
		</SettingsPage>
	);
}
