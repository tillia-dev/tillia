import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { meOptions, useSetFeatureFlag } from "@/api/me.query";
import { Group, SettingsPage } from "@/components/settings";
import { Switch } from "@/components/ui/switch";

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
		<SettingsPage title="Experimental">
			<Group
				note={
					set.isError
						? "Couldn't save; try again."
						: "Unfinished, and may change. Only your account is affected."
				}
			>
				<div className="flex items-center justify-between gap-6 px-4 py-3">
					<div className="min-w-0">
						<label htmlFor="new-design" className="text-sm font-medium">
							New design
						</label>
						<p
							id="new-design-what"
							className="text-sm text-pretty text-muted-foreground"
						>
							Every chart on one timeline. Drag any of them to move through your
							history, pinch to zoom.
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
