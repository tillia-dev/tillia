import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { format } from "date-fns";
import {
	Check,
	ChevronRight,
	Link2,
	Trash2,
	Upload,
	Watch,
	Weight,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { instanceOptions } from "@/api/instance.query";
import {
	integrationsOptions,
	type UseIntegrationsReturn,
	useConnectGarmin,
	useConnectWithings,
	useDeleteIntegration,
	useImportHistory,
	useImportWhoop,
	useIntegrations,
} from "@/api/integrations.query";
import { useAppForm } from "@/components/form";
import { NotSetUp } from "@/components/not-set-up";
import { Group, Row } from "@/components/settings";
import {
	formatWhen,
	SyncFailureAlert,
	SyncSummary,
} from "@/components/sync-state";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";
import { Empty, EmptyDescription } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { docsUrl } from "@/lib/docs";
import { cn } from "@/lib/utils";

/**
 * A vendor the server can connect, as its integrations route types it; the
 * route never lists `manual` (what the member typed in).
 */
export type Vendor = Exclude<UseIntegrationsReturn[number]["vendor"], "manual">;

/**
 * The vendors tillia can connect, at most one integration each, and only
 * those: one it can't connect would be offered with nothing behind it.
 */
export const availableIntegrations: {
	vendor: Vendor;
	name: string;
	description: string;
}[] = [
	{
		vendor: "withings",
		name: "Withings",
		description: "Smart scales, blood pressure monitors, and sleep trackers",
	},
	{
		vendor: "garmin",
		name: "Garmin",
		description: "GPS fitness trackers and smartwatches",
	},
	{
		vendor: "whoop",
		name: "WHOOP",
		description: "Daily metrics and sleep from an export. Also works with NOOP",
	},
];

/**
 * Said beside Garmin wherever it is offered: it signs in as the member
 * through a community library, and Garmin can break it at any time.
 */
function Unofficial() {
	return (
		<span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground ring-1 ring-foreground/10">
			Unofficial
		</span>
	);
}

function GarminConnectSheet({ reconnect = false }: { reconnect?: boolean }) {
	const action = reconnect ? "Reconnect" : "Connect";
	const [open, setOpen] = useState(false);
	const connect = useConnectGarmin();
	const form = useAppForm({
		defaultValues: { email: "", password: "" },
		onSubmit: async ({ value }) => {
			await connect.mutateAsync(value).then(
				() => {
					setOpen(false);
					window.location.reload();
				},
				() => {},
			);
		},
	});

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				setOpen(next);
				if (!next) {
					form.reset();
					connect.reset();
				}
			}}
		>
			<DialogTrigger render={<Button variant="outline" size="sm" />}>
				{action}
			</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{action} Garmin</DialogTitle>
					<DialogDescription>
						{reconnect
							? "Sign in again, for example after changing your Garmin password. Use the same Garmin account."
							: "Enter your Garmin Connect credentials to sync your data."}
					</DialogDescription>
				</DialogHeader>
				<p className="text-xs text-muted-foreground">
					This uses your own Garmin login through the community garminconnect
					library, not an official Garmin API, so it can break when Garmin
					changes things.{" "}
					<a
						href={docsUrl("integrations/garmin")}
						target="_blank"
						rel="noreferrer"
						className="underline underline-offset-4 hover:text-foreground"
					>
						More about this
					</a>
				</p>
				<form
					noValidate
					className="flex flex-col gap-2"
					onSubmit={(e) => {
						e.preventDefault();
						void form.handleSubmit();
					}}
				>
					<form.AppField
						name="email"
						validators={{
							onBlur: ({ value }) =>
								/^\S+@\S+\.\S+$/.test(value)
									? undefined
									: "Enter your Garmin email",
						}}
					>
						{(f) => (
							<f.TextField
								label="Email"
								type="email"
								autoComplete="email"
								placeholder="your@email.com"
							/>
						)}
					</form.AppField>
					<form.AppField
						name="password"
						validators={{
							onBlur: ({ value }) =>
								value ? undefined : "Enter your password",
						}}
					>
						{(f) => (
							<f.TextField
								label="Password"
								type="password"
								autoComplete="current-password"
							/>
						)}
					</form.AppField>
					<p className="text-xs text-muted-foreground">
						{reconnect
							? "Your data stays, and we import what's missing in the background."
							: "We import your history newest first, month by month, until we reach a year with nothing in it. It runs in the background."}
					</p>
					{connect.error && (
						<p role="alert" className="text-sm text-destructive">
							{connect.error.message}
						</p>
					)}
					<div className="flex justify-end pt-2">
						<form.AppForm>
							<form.SubmitButton pendingLabel="Connecting...">
								{action}
							</form.SubmitButton>
						</form.AppForm>
					</div>
				</form>
			</DialogContent>
		</Dialog>
	);
}

/**
 * WHOOP has no API to connect: the member uploads the zip WHOOP's app (or
 * NOOP) exports, as often as they like; each upload updates the days it
 * covers.
 */
function WhoopImportSheet({ imported }: { imported: boolean }) {
	const [open, setOpen] = useState(false);
	const [file, setFile] = useState<File>();
	const queryClient = useQueryClient();
	const {
		mutate: upload,
		isPending,
		data: result,
		error,
		reset,
	} = useImportWhoop({
		// New days for every chart, and the integration on its first import.
		onSuccess: () => queryClient.invalidateQueries(),
	});

	const onOpenChange = (next: boolean) => {
		setOpen(next);
		if (!next) {
			setFile(undefined);
			reset();
		}
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogTrigger render={<Button variant="outline" size="sm" />}>
				{imported ? "Import again" : "Import"}
			</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Import a WHOOP export</DialogTitle>
					<DialogDescription>
						Daily metrics (recovery, strain, HRV, resting heart rate, skin
						temperature) and sleep, from WHOOP's own export or NOOP's.
					</DialogDescription>
				</DialogHeader>
				<ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
					<li>
						WHOOP app: App Settings, Data Export. WHOOP emails a link to a zip.
					</li>
					<li>NOOP: Settings, Backup &amp; restore, Export CSV.</li>
					<li>
						Upload the zip as it is. Importing again is safe: days are updated,
						never doubled. Workouts and the journal aren't imported.{" "}
						<a
							href={docsUrl("integrations/whoop")}
							target="_blank"
							rel="noreferrer"
							className="underline underline-offset-4 hover:text-foreground"
						>
							More about this
						</a>
					</li>
				</ul>
				{result ? (
					<div className="space-y-1 rounded-xl bg-muted/60 p-3 text-sm">
						<p className="font-medium">
							{result.days} {result.days === 1 ? "day" : "days"} and{" "}
							{result.sleeps} {result.sleeps === 1 ? "sleep" : "sleeps"}{" "}
							imported
						</p>
						{result.from && result.to && (
							<p className="text-xs text-muted-foreground">
								{format(new Date(`${result.from}T00:00`), "d MMM yyyy")} to{" "}
								{format(new Date(`${result.to}T00:00`), "d MMM yyyy")}
								{result.writer === "noop" && ", from NOOP"}
							</p>
						)}
						{result.skipped.map((s) => (
							<p key={s.reason} className="text-xs text-muted-foreground">
								Skipped {s.count}: {s.reason}
							</p>
						))}
					</div>
				) : (
					<div className="grid gap-2 py-2">
						<Label htmlFor="whoop-export">Export (.zip)</Label>
						<Input
							id="whoop-export"
							type="file"
							accept=".zip,application/zip"
							onChange={(e) => {
								setFile(e.target.files?.[0]);
								reset();
							}}
						/>
						{error && (
							<p className="text-xs text-destructive">{error.message}</p>
						)}
					</div>
				)}
				<div className="flex justify-end">
					{result ? (
						<Button onClick={() => onOpenChange(false)}>Done</Button>
					) : (
						<Button
							onClick={() => file && upload(file)}
							disabled={isPending || !file}
						>
							<Upload />
							{isPending ? "Importing..." : "Import"}
						</Button>
					)}
				</div>
			</DialogContent>
		</Dialog>
	);
}

type ImportState = NonNullable<UseIntegrationsReturn[number]["import"]>;

/** "March 2026" for a "2026-03" cursor. */
const monthName = (month: string) =>
	format(new Date(`${month}-01T00:00`), "MMMM yyyy");

/** Where a history import is, in a line; null when none was ever queued. */
function importStatus(state: ImportState | null) {
	if (!state) return null;
	const readings = `${state.imported.toLocaleString("en-GB")} ${
		state.imported === 1 ? "reading" : "readings"
	}`;
	switch (state.status) {
		case "queued":
			return "Import queued";
		case "running":
			return state.cursor
				? `Importing ${monthName(state.cursor)} · ${readings} so far`
				: `Importing · ${readings} so far`;
		case "done":
			return `History imported · ${readings}${
				state.finishedAt
					? ` · finished ${format(new Date(state.finishedAt), "d MMM yyyy")}`
					: ""
			}`;
		case "failed":
			return `Import stopped: ${state.error ?? "unknown error"}`;
	}
}

/**
 * A connected Garmin or Withings: its history import's progress, and the
 * button that starts one (again). The list polls while one is under way.
 */
function ImportHistory({
	vendor,
	state,
}: {
	vendor: "garmin" | "withings";
	state: ImportState | null;
}) {
	const queryClient = useQueryClient();
	const start = useImportHistory({
		onSuccess: () =>
			queryClient.invalidateQueries({
				queryKey: integrationsOptions().queryKey,
			}),
	});
	const active = state?.status === "queued" || state?.status === "running";
	const status = importStatus(state);
	return (
		<div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
			<p
				className={cn(
					"min-w-0 text-xs",
					state?.status === "failed"
						? "text-destructive"
						: "text-muted-foreground",
				)}
				aria-live="polite"
			>
				{start.error ? start.error.message : status}
			</p>
			<Button
				variant="outline"
				size="sm"
				className="shrink-0 max-sm:w-full"
				disabled={active || start.isPending}
				onClick={() => start.mutate(vendor)}
			>
				Import history
			</Button>
		</div>
	);
}

function WithingsConnectButton({ label = "Connect" }: { label?: string }) {
	const { mutate: connect, isPending } = useConnectWithings({
		onSuccess: ({ url }) => {
			window.location.href = url;
		},
		onError: (error) => {
			alert(error.message || "Failed to connect");
		},
	});

	return (
		<Button
			variant="outline"
			size="sm"
			onClick={() => connect()}
			disabled={isPending}
		>
			{isPending ? "Connecting..." : label}
		</Button>
	);
}

/**
 * What setting a vendor up does, said when this install hasn't: whoever
 * runs it has to, so this asks rather than offering a Connect that fails.
 */
export const notSetUp = {
	withings: (
		<NotSetUp
			icon={Weight}
			title="Withings isn't set up here"
			action="Set up Withings"
			page="integrations/withings"
			className="mt-3 bg-card"
		>
			It brings in weight, blood pressure and sleep from Withings devices. Ask
			whoever runs this Tillia to set it up.
		</NotSetUp>
	),
	garmin: (
		<NotSetUp
			icon={Watch}
			title="Garmin isn't set up here"
			action="Set up Garmin"
			page="integrations/garmin"
			className="mt-3 bg-card"
		>
			It brings in workouts, sleep and heart data from a Garmin watch. Ask
			whoever runs this Tillia to turn it on.
		</NotSetUp>
	),
} as const satisfies Partial<Record<Vendor, ReactNode>>;

/**
 * One vendor in Available Integrations. `configured`: whether this install
 * has the vendor set up (undefined while that loads). Not set up and not
 * connected: what it is and the docs, no Connect. Set up: Connect, the
 * member's own step.
 */
export function AvailableIntegration({
	vendor,
	name,
	description,
	connected,
	configured,
}: {
	vendor: Vendor;
	name: string;
	description: string;
	connected: boolean;
	configured: boolean | undefined;
}) {
	const missing = configured === false && !connected;
	// Imported again at will, so offered whether or not it already was.
	if (vendor === "whoop")
		return (
			<div data-slot="settings-source" className="rounded-xl bg-muted/60 p-3">
				<div className="flex items-center justify-between gap-3">
					<div className="flex min-w-0 items-center gap-3">
						<Link2 className="size-4 shrink-0 text-muted-foreground" />
						<div className="min-w-0">
							<p className="text-sm font-medium">{name}</p>
							<p className="text-xs text-muted-foreground">{description}</p>
						</div>
					</div>
					<div className="flex h-8 min-w-24 shrink-0 items-center justify-end">
						<WhoopImportSheet imported={connected} />
					</div>
				</div>
			</div>
		);
	return (
		<div data-slot="settings-source" className="rounded-xl bg-muted/60 p-3">
			<div className="flex items-center justify-between gap-3">
				<div className="flex min-w-0 items-center gap-3">
					<Link2 className="size-4 shrink-0 text-muted-foreground" />
					<div className="min-w-0">
						<p className="flex items-center gap-2 text-sm font-medium">
							{name}
							{vendor === "garmin" && <Unofficial />}
						</p>
						<p className="text-xs text-muted-foreground">{description}</p>
					</div>
				</div>
				{/* One size for a check or Connect: the text beside
				    wraps the same before and after the integrations load.
				    When it was connected is in the card above. */}
				<div className="flex h-8 min-w-24 shrink-0 items-center justify-end">
					{connected ? (
						<Check className="size-4 text-good" />
					) : configured === undefined || missing ? null : vendor ===
						"garmin" ? (
						<GarminConnectSheet />
					) : (
						<WithingsConnectButton />
					)}
				</div>
			</div>
			{missing && notSetUp[vendor]}
		</div>
	);
}

// "16 Jul 2026" rather than a locale-dependent 7/16/2026, which reads as
// 7th of the 16th month to half the world; short, so it fits a phone.
const formatDate = (date: Date | string | null) =>
	date ? format(new Date(date), "d MMM yyyy") : "N/A";

export const vendorName = (vendor: string) =>
	availableIntegrations.find((a) => a.vendor === vendor)?.name ?? vendor;

/** The connected data sources and the ones to connect, as a Settings page. */
export function Integrations() {
	const { integrations, isLoading } = useIntegrations();
	const { data: instance } = useQuery(instanceOptions);

	const connectedVendors = new Set(
		integrations?.map((i) => i.vendor.toLowerCase()) || [],
	);

	return (
		<div className="space-y-8">
			{/* As tall as every vendor connected, whatever the state, so the
			    group below never moves. */}
			<Group label="Connected">
				{isLoading ? (
					availableIntegrations.map(({ vendor }) => (
						<div key={vendor} className="px-4 py-3">
							<Skeleton className="h-9" />
						</div>
					))
				) : integrations && integrations.length > 0 ? (
					integrations.map((integration) => (
						<Link
							key={integration.id}
							to="/settings/integrations/$vendor"
							params={{ vendor: integration.vendor }}
							className="flex items-center gap-3 px-4 py-3 outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset active:bg-muted"
						>
							<Link2 className="size-4 shrink-0 text-muted-foreground" />
							<div className="min-w-0 flex-1">
								<p className="text-sm font-medium">
									{vendorName(integration.vendor)}
								</p>
								<SyncSummary integration={integration} />
							</div>
							<ChevronRight className="size-4 text-muted-foreground" />
						</Link>
					))
				) : (
					<Empty className="h-24 p-0">
						<EmptyDescription>No integrations connected</EmptyDescription>
					</Empty>
				)}
			</Group>

			<section data-slot="settings-group" className="space-y-2">
				<h2
					data-slot="settings-label"
					className="px-1 text-sm text-muted-foreground"
				>
					Add a source
				</h2>
				<div className="space-y-2">
					{/* WHOOP stays: an export is imported again at will. */}
					{availableIntegrations
						.filter(
							({ vendor }) =>
								vendor === "whoop" || !connectedVendors.has(vendor),
						)
						.map((integration) => (
							<AvailableIntegration
								key={integration.vendor}
								{...integration}
								connected={connectedVendors.has(integration.vendor)}
								configured={instance?.[integration.vendor]}
							/>
						))}
				</div>
			</section>
		</div>
	);
}

/**
 * One source's page: when it was connected and last synced, its history
 * import (or WHOOP's upload), and removing it. A vendor not connected gets
 * its Connect instead.
 */
export function IntegrationDetail({ vendor }: { vendor: string }) {
	const { integrations, isLoading } = useIntegrations();
	const { data: instance } = useQuery(instanceOptions);
	const remove = useDeleteIntegration({
		// A full load, so nothing cached still shows what it brought in.
		onSuccess: () => window.location.assign("/settings/integrations"),
	});

	const integration = integrations?.find((i) => i.vendor === vendor);
	const known = availableIntegrations.find((a) => a.vendor === vendor);

	if (isLoading) return <Skeleton className="h-24 rounded-xl" />;
	if (!integration)
		return known ? (
			<AvailableIntegration
				{...known}
				connected={false}
				configured={instance?.[known.vendor]}
			/>
		) : (
			<p className="text-sm text-muted-foreground">
				Tillia has no source called {vendor}.
			</p>
		);

	const name = vendorName(integration.vendor);
	const reconnect =
		integration.vendor === "garmin" && instance?.garmin ? (
			<GarminConnectSheet reconnect />
		) : integration.vendor === "withings" && instance?.withings ? (
			<WithingsConnectButton label="Reconnect" />
		) : null;
	// Then the button is in the alert, where it's asked for, and only there.
	const needsReconnect = integration.sync?.error?.kind === "reconnect";
	return (
		<>
			<SyncFailureAlert
				name={name}
				integration={integration}
				action={needsReconnect && reconnect}
			/>
			<Group label="Status">
				<Row label="Connected">{formatDate(integration.createdAt)}</Row>
				<Row label="Last synced">
					{integration.lastSyncedAt
						? formatWhen(integration.lastSyncedAt)
						: "Not synced yet"}
				</Row>
				<Row label="Last new data">
					{integration.lastDataAt
						? formatWhen(integration.lastDataAt)
						: "None yet"}
				</Row>
			</Group>

			{(integration.vendor === "garmin" ||
				integration.vendor === "withings") && (
				<Group
					label="History"
					note="Newest first, month by month, until a year with nothing in it."
				>
					<ImportHistory
						vendor={integration.vendor}
						state={integration.import}
					/>
				</Group>
			)}

			{integration.vendor === "whoop" && (
				<Group label="Export">
					<div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2">
						<span className="text-sm">Upload a newer export</span>
						<WhoopImportSheet imported />
					</div>
				</Group>
			)}

			{reconnect && !needsReconnect && (
				<Group note={`Signs in again and keeps everything ${name} brought in.`}>
					<div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2">
						<span className="text-sm">Reconnect {name}</span>
						{reconnect}
					</div>
				</Group>
			)}

			<Group
				note={
					remove.error
						? remove.error.message
						: `Deletes everything ${name} brought in.`
				}
			>
				<button
					type="button"
					disabled={remove.isPending}
					onClick={() => {
						if (confirm(`Remove ${name}? This deletes all its data.`))
							remove.mutate(integration.id);
					}}
					className="flex min-h-12 w-full items-center gap-3 px-4 text-left text-sm text-destructive outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset active:bg-muted disabled:opacity-50"
				>
					<Trash2 className="size-4" />
					Remove {name}
				</button>
			</Group>
		</>
	);
}
