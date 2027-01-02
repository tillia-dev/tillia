import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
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
import { t } from "@/i18n";
import { formatDate } from "@/i18n/format";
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
		get description() {
			return t("connect.describe.withings");
		},
	},
	{
		vendor: "garmin",
		name: "Garmin",
		get description() {
			return t("connect.describe.garmin");
		},
	},
	{
		vendor: "whoop",
		name: "WHOOP",
		get description() {
			return t("connect.describe.whoop");
		},
	},
];

/**
 * Said beside Garmin wherever it is offered: it signs in as the member
 * through a community library, and Garmin can break it at any time.
 */
function Unofficial() {
	return (
		<span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground ring-1 ring-foreground/10">
			{t("connect.unofficial")}
		</span>
	);
}

function GarminConnectSheet({ reconnect = false }: { reconnect?: boolean }) {
	const action = reconnect ? t("connect.reconnect") : t("connect.connect");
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
					<DialogTitle>
						{reconnect
							? t("connect.garmin.reconnectTitle")
							: t("connect.garmin.connectTitle")}
					</DialogTitle>
					<DialogDescription>
						{reconnect
							? t("connect.garmin.reconnectAbout")
							: t("connect.garmin.connectAbout")}
					</DialogDescription>
				</DialogHeader>
				<p className="text-xs text-muted-foreground">
					{t.rich("connect.garmin.unofficialAbout", {
						a: (chunks) => (
							<a
								href={docsUrl("integrations/garmin")}
								target="_blank"
								rel="noreferrer"
								className="underline underline-offset-4 hover:text-foreground"
							>
								{chunks}
							</a>
						),
					})}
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
									: t("connect.enterGarminEmail"),
						}}
					>
						{(f) => (
							<f.TextField
								label={t("connect.garmin.email")}
								type="email"
								autoComplete="email"
								placeholder={t("connect.garmin.emailExample")}
							/>
						)}
					</form.AppField>
					<form.AppField
						name="password"
						validators={{
							onBlur: ({ value }) =>
								value ? undefined : t("connect.enterPassword"),
						}}
					>
						{(f) => (
							<f.TextField
								label={t("connect.garmin.password")}
								type="password"
								autoComplete="current-password"
							/>
						)}
					</form.AppField>
					<p className="text-xs text-muted-foreground">
						{reconnect
							? t("connect.garmin.keepsData")
							: t("connect.importsHistory")}
					</p>
					{connect.error && (
						<p role="alert" className="text-sm text-destructive">
							{connect.error.message}
						</p>
					)}
					<div className="flex justify-end pt-2">
						<form.AppForm>
							<form.SubmitButton pendingLabel={t("connect.connecting")}>
								{action}
							</form.SubmitButton>
						</form.AppForm>
					</div>
				</form>
			</DialogContent>
		</Dialog>
	);
}

/** A "2026-03-08" from the server, as a date to read. */
const day = (date: string) =>
	formatDate(new Date(`${date}T00:00`), "dayMonthYear");

/**
 * Why rows of an export were left out, by the server's English reason
 * (lib/whoop/export.ts and routes/import.ts there). One not listed is shown
 * as it came.
 */
const SKIPPED: Record<string, () => string> = {
	"cycle without a readable date": () => t("connect.whoop.reasons.cycleNoDate"),
	"another cycle already covers that day": () =>
		t("connect.whoop.reasons.cycleSameDay"),
	"cycle without values (not yet scored)": () =>
		t("connect.whoop.reasons.cycleEmpty"),
	"nap (only main sleeps are nights)": () => t("connect.whoop.reasons.nap"),
	"sleep without readable times": () => t("connect.whoop.reasons.sleepNoTimes"),
	"sleep ending before it starts": () =>
		t("connect.whoop.reasons.sleepBackwards"),
	"sleep without stage durations": () =>
		t("connect.whoop.reasons.sleepNoStages"),
	"shorter of two sleeps on one day": () =>
		t("connect.whoop.reasons.sleepShorter"),
	"night already stored from Garmin": () =>
		t("connect.whoop.reasons.keptGarmin"),
};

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
				{imported ? t("connect.whoop.importAgain") : t("connect.whoop.import")}
			</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{t("connect.whoop.title")}</DialogTitle>
					<DialogDescription>{t("connect.whoop.about")}</DialogDescription>
				</DialogHeader>
				<ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
					<li>{t("connect.whoop.fromWhoop")}</li>
					<li>{t("connect.whoop.fromNoop")}</li>
					<li>
						{t.rich("connect.whoop.upload", {
							a: (chunks) => (
								<a
									href={docsUrl("integrations/whoop")}
									target="_blank"
									rel="noreferrer"
									className="underline underline-offset-4 hover:text-foreground"
								>
									{chunks}
								</a>
							),
						})}
					</li>
				</ul>
				{result ? (
					<div className="space-y-1 rounded-xl bg-muted/60 p-3 text-sm">
						<p className="font-medium">
							{t("connect.whoop.imported", {
								days: result.days,
								sleeps: result.sleeps,
							})}
						</p>
						{result.from && result.to && (
							<p className="text-xs text-muted-foreground">
								{t(
									result.writer === "noop"
										? "connect.whoop.periodNoop"
										: "connect.whoop.period",
									{ from: day(result.from), to: day(result.to) },
								)}
							</p>
						)}
						{result.skipped.map((s) => (
							<p key={s.reason} className="text-xs text-muted-foreground">
								{t("connect.whoop.skipped", {
									count: s.count,
									reason: SKIPPED[s.reason]?.() ?? s.reason,
								})}
							</p>
						))}
					</div>
				) : (
					<div className="grid gap-2 py-2">
						<Label htmlFor="whoop-export">{t("connect.whoop.file")}</Label>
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
						<Button onClick={() => onOpenChange(false)}>
							{t("connect.whoop.done")}
						</Button>
					) : (
						<Button
							onClick={() => file && upload(file)}
							disabled={isPending || !file}
						>
							<Upload />
							{isPending
								? t("connect.whoop.importing")
								: t("connect.whoop.import")}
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
	formatDate(new Date(`${month}-01T00:00`), "monthYearLong");

/** Where a history import is, in a line; null when none was ever queued. */
function importStatus(state: ImportState | null) {
	if (!state) return null;
	const n = state.imported;
	switch (state.status) {
		case "queued":
			return t("connect.history.queued");
		case "running":
			return state.cursor
				? t("connect.history.runningMonth", {
						month: monthName(state.cursor),
						n,
					})
				: t("connect.history.running", { n });
		case "done":
			return state.finishedAt
				? t("connect.history.doneOn", {
						n,
						date: formatDate(new Date(state.finishedAt), "dayMonthYear"),
					})
				: t("connect.history.done", { n });
		case "failed":
			return state.error == null
				? t("connect.history.stoppedUnknown")
				: t("connect.history.stopped", { error: state.error });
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
				{t("connect.history.start")}
			</Button>
		</div>
	);
}

function WithingsConnectButton({
	label = t("connect.connect"),
}: {
	label?: string;
}) {
	const { mutate: connect, isPending } = useConnectWithings({
		onSuccess: ({ url }) => {
			window.location.href = url;
		},
		onError: (error) => {
			alert(error.message || t("connect.errors.connect"));
		},
	});

	return (
		<Button
			variant="outline"
			size="sm"
			onClick={() => connect()}
			disabled={isPending}
		>
			{isPending ? t("connect.connecting") : label}
		</Button>
	);
}

/**
 * What setting a vendor up does, said when this install hasn't: whoever
 * runs it has to, so this asks rather than offering a Connect that fails.
 */
export const notSetUp = {
	get withings() {
		return (
			<NotSetUp
				icon={Weight}
				title={t("connect.notSetUp.withingsTitle")}
				action={t("connect.notSetUp.withingsAction")}
				page="integrations/withings"
				className="mt-3 bg-card"
			>
				{t("connect.notSetUp.withingsAbout")}
			</NotSetUp>
		);
	},
	get garmin() {
		return (
			<NotSetUp
				icon={Watch}
				title={t("connect.notSetUp.garminTitle")}
				action={t("connect.notSetUp.garminAction")}
				page="integrations/garmin"
				className="mt-3 bg-card"
			>
				{t("connect.notSetUp.garminAbout")}
			</NotSetUp>
		);
	},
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
			<Group label={t("connect.list.connected")}>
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
						<EmptyDescription>{t("connect.list.empty")}</EmptyDescription>
					</Empty>
				)}
			</Group>

			<section data-slot="settings-group" className="space-y-2">
				<h2
					data-slot="settings-label"
					className="px-1 text-sm text-muted-foreground"
				>
					{t("connect.list.add")}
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
				{t("connect.detail.unknown", { vendor })}
			</p>
		);

	const name = vendorName(integration.vendor);
	const reconnect =
		integration.vendor === "garmin" && instance?.garmin ? (
			<GarminConnectSheet reconnect />
		) : integration.vendor === "withings" && instance?.withings ? (
			<WithingsConnectButton label={t("connect.reconnect")} />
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
			<Group label={t("connect.detail.status")}>
				<Row label={t("connect.detail.connected")}>
					{integration.createdAt
						? formatDate(new Date(integration.createdAt), "dayMonthYear")
						: t("common.notAvailable")}
				</Row>
				<Row label={t("connect.detail.lastSynced")}>
					{integration.lastSyncedAt
						? formatWhen(integration.lastSyncedAt)
						: t("connect.sync.notYet")}
				</Row>
				<Row label={t("connect.detail.lastNewData")}>
					{integration.lastDataAt
						? formatWhen(integration.lastDataAt)
						: t("connect.detail.noneYet")}
				</Row>
			</Group>

			{(integration.vendor === "garmin" ||
				integration.vendor === "withings") && (
				<Group
					label={t("connect.history.label")}
					note={t("connect.history.note")}
				>
					<ImportHistory
						vendor={integration.vendor}
						state={integration.import}
					/>
				</Group>
			)}

			{integration.vendor === "whoop" && (
				<Group label={t("connect.detail.export")}>
					<div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2">
						<span className="text-sm">{t("connect.detail.newerExport")}</span>
						<WhoopImportSheet imported />
					</div>
				</Group>
			)}

			{reconnect && !needsReconnect && (
				<Group note={t("connect.detail.reconnectNote", { name })}>
					<div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2">
						<span className="text-sm">
							{t("connect.detail.reconnect", { name })}
						</span>
						{reconnect}
					</div>
				</Group>
			)}

			<Group
				note={
					remove.error
						? remove.error.message
						: t("connect.detail.removeNote", { name })
				}
			>
				<button
					type="button"
					disabled={remove.isPending}
					onClick={() => {
						if (confirm(t("connect.detail.removeConfirm", { name })))
							remove.mutate(integration.id);
					}}
					className="flex min-h-12 w-full items-center gap-3 px-4 text-left text-sm text-destructive outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset active:bg-muted disabled:opacity-50"
				>
					<Trash2 className="size-4" />
					{t("connect.detail.remove", { name })}
				</button>
			</Group>
		</>
	);
}
