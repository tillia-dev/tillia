import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import {
	Calendar as CalendarIcon,
	Check,
	Link2,
	Trash2,
	Upload,
	Watch,
	Weight,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { instanceOptions } from "@/api/instance.query";
import {
	type UseIntegrationsReturn,
	useConnectGarmin,
	useConnectWithings,
	useDeleteIntegration,
	useImportWhoop,
	useIntegrations,
} from "@/api/integrations.query";
import { NotSetUp } from "@/components/not-set-up";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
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
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { docsUrl } from "@/lib/docs";

type Integration = {
	id: string;
	vendor: string;
	createdAt: Date | string | null;
	lastSyncedAt: Date | string | null;
};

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

function GarminConnectSheet() {
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [open, setOpen] = useState(false);

	const { mutate: connect, isPending } = useConnectGarmin({
		onSuccess: () => {
			setOpen(false);
			setEmail("");
			setPassword("");
			window.location.reload();
		},
		onError: (error) => {
			alert(error.message || "Failed to connect");
		},
	});

	const [startDate, setStartDate] = useState<Date | undefined>(() => {
		const d = new Date();
		d.setMonth(d.getMonth() - 1);
		return d;
	});

	const handleConnect = () => {
		connect({
			email,
			password,
			startDate: startDate ? format(startDate, "yyyy-MM-dd") : undefined,
		});
	};

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger render={<Button variant="outline" size="sm" />}>
				Connect
			</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Connect Garmin</DialogTitle>
					<DialogDescription>
						Enter your Garmin Connect credentials to sync your data.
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
				<div className="grid gap-4 py-4">
					<div className="grid gap-2">
						<Label>Email</Label>
						<Input
							type="email"
							value={email}
							onChange={(e) => setEmail(e.target.value)}
							placeholder="your@email.com"
						/>
					</div>
					<div className="grid gap-2">
						<Label>Password</Label>
						<Input
							type="password"
							value={password}
							onChange={(e) => setPassword(e.target.value)}
						/>
					</div>
					<div className="grid gap-2">
						<Label>Import data from</Label>
						<Popover>
							<PopoverTrigger
								render={
									<Button
										variant="outline"
										className="w-full justify-start text-left font-normal"
									/>
								}
							>
								<CalendarIcon />
								{startDate ? (
									format(startDate, "PPP")
								) : (
									<span>Pick a date</span>
								)}
							</PopoverTrigger>
							<PopoverContent className="w-auto p-0" align="start">
								<Calendar
									mode="single"
									selected={startDate}
									onSelect={setStartDate}
									autoFocus
								/>
							</PopoverContent>
						</Popover>
						<p className="text-xs text-muted-foreground">
							Data from this date will be imported (default: last month)
						</p>
					</div>
				</div>
				<div className="flex justify-end">
					<Button
						onClick={handleConnect}
						disabled={isPending || !email || !password}
					>
						{isPending ? "Connecting..." : "Connect"}
					</Button>
				</div>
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

function WithingsConnectButton() {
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
			{isPending ? "Connecting..." : "Connect"}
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
			<div className="rounded-xl bg-muted/60 p-3">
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
		<div className="rounded-xl bg-muted/60 p-3">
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
						<Check className="size-4 text-green-600" />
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

/** The connected data sources and the ones to connect, as Profile's section. */
export function Integrations() {
	const { integrations, isLoading } = useIntegrations();
	const { data: instance } = useQuery(instanceOptions);

	const { mutate: deleteIntegration, isPending: isDeleting } =
		useDeleteIntegration({
			onSuccess: () => {
				window.location.reload();
			},
		});

	const handleDelete = (id: string) => {
		if (
			!confirm(
				"Disconnect this integration? This will delete all related data.",
			)
		) {
			return;
		}
		deleteIntegration(id);
	};

	// "16 Jul 2026" rather than a locale-dependent 7/16/2026, which reads as
	// 7th of the 16th month to half the world; short, so it fits a phone.
	const formatDate = (date: Date | string | null) => {
		if (!date) return "N/A";
		return format(new Date(date), "d MMM yyyy");
	};

	const connectedVendors = new Set(
		(integrations as Integration[] | undefined)?.map((i) =>
			i.vendor.toLowerCase(),
		) || [],
	);

	return (
		<div className="space-y-6">
			<Card>
				<CardHeader>
					<CardTitle>Connected Integrations</CardTitle>
					<CardDescription>
						Your currently connected health data sources
					</CardDescription>
				</CardHeader>
				{/* As tall as every vendor connected (two 76px rows), whatever
				    the state, so the card below never moves. */}
				<CardContent className="min-h-40">
					{isLoading ? (
						<div className="space-y-2">
							{availableIntegrations.map(({ vendor }) => (
								<Skeleton key={vendor} className="h-[76px] rounded-xl" />
							))}
						</div>
					) : integrations && integrations.length > 0 ? (
						<div className="space-y-2">
							{(integrations as Integration[]).map((integration) => (
								<div
									key={integration.id}
									className="flex items-center justify-between gap-3 rounded-xl bg-muted/60 p-3"
								>
									<div className="flex min-w-0 items-center gap-3">
										<Link2 className="size-4 shrink-0 text-muted-foreground" />
										<div className="min-w-0">
											<p className="text-sm font-medium">
												{availableIntegrations.find(
													(a) => a.vendor === integration.vendor,
												)?.name ?? integration.vendor}
											</p>
											{/* A line each, never wrapping: the row keeps the
											    skeleton's height at any width. */}
											<p className="truncate text-xs text-muted-foreground">
												Connected {formatDate(integration.createdAt)}
											</p>
											<p className="truncate text-xs text-muted-foreground">
												Last synced{" "}
												{integration.lastSyncedAt
													? formatDate(integration.lastSyncedAt)
													: "never"}
											</p>
										</div>
									</div>
									<div className="flex items-center gap-2">
										<Button
											variant="ghost"
											size="sm"
											className="text-muted-foreground hover:text-destructive"
											onClick={() => handleDelete(integration.id)}
											disabled={isDeleting}
										>
											<Trash2 className="size-4" />
											Remove
										</Button>
										<Check className="size-4 text-green-600" />
									</div>
								</div>
							))}
						</div>
					) : (
						<Empty className="h-40 p-0">
							<EmptyDescription>No integrations connected</EmptyDescription>
						</Empty>
					)}
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle>Available Integrations</CardTitle>
					<CardDescription>
						Connect more health data sources to get a complete picture
					</CardDescription>
				</CardHeader>
				<CardContent>
					<div className="space-y-2">
						{availableIntegrations.map((integration) => (
							<AvailableIntegration
								key={integration.vendor}
								{...integration}
								connected={connectedVendors.has(integration.vendor)}
								configured={instance?.[integration.vendor]}
							/>
						))}
					</div>
				</CardContent>
			</Card>
		</div>
	);
}
