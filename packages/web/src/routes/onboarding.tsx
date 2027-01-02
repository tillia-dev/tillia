// First-run onboarding: name, birth date, sex, weight and height, then the
// integrations to connect. The owner is then asked, this once, about the usage
// report. Each step saves as the member continues, so leaving halfway keeps
// what they answered. Finishing or skipping marks it
// done (`onboardedAt`); until then the dashboard sends the member here
// (lib/onboarding.ts). Settings → Profile links back in to go through it again.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { format, subYears } from "date-fns";
import { Check, ChevronRight, Plus, Upload, X } from "lucide-react";
import { useRef, useState } from "react";
import { instanceOptions } from "@/api/instance.query";
import {
	useConnectGarmin,
	useConnectWithings,
	useImportWhoop,
	useIntegrations,
} from "@/api/integrations.query";
import { meOptions, useSaveBody, useUpdateMe } from "@/api/me.query";
import { sessionOptions } from "@/api/session.query";
import { usageReportOptions, useAllowUsageReport } from "@/api/usage.query";
import { BrandMark } from "@/components/brand-mark";
import { Flower } from "@/components/flower";
import { useAppForm } from "@/components/form";
import { notSetUp, type Vendor } from "@/components/integrations";
import { SignIn } from "@/components/sign-in";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { APP_NAME } from "@/lib/brand";
import { docsUrl } from "@/lib/docs";
import { WITHINGS_RETURN_KEY } from "@/lib/onboarding";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/onboarding")({
	// `?step=integrations`: back from Withings' sign-in, on the step it left.
	validateSearch: (
		search: Record<string, unknown>,
	): {
		step?: "integrations";
	} => (search.step === "integrations" ? { step: "integrations" } : {}),
	component: RouteComponent,
});

const VENDORS: { id: Vendor; name: string; note: string }[] = [
	{
		id: "garmin",
		name: "Garmin",
		get note() {
			return t("connect.onboarding.garminNote");
		},
	},
	{
		id: "withings",
		name: "Withings",
		get note() {
			return t("connect.onboarding.withingsNote");
		},
	},
	{
		id: "whoop",
		name: "WHOOP",
		get note() {
			return t("connect.onboarding.whoopNote");
		},
	},
];
const vendorName = (v: Vendor) => VENDORS.find((x) => x.id === v)?.name ?? v;

/** What onboarding asks, as the form holds it: nested, typed, one source of truth. */
type Answers = {
	profile: {
		name: string;
		birthDate: string;
		sex: "" | "female" | "male";
		body: { weightKg: string; heightCm: string };
	};
	/** "Integration not listed": the ones people ask for. A demo: never saved. */
	requests: { name: string }[];
	/** The owner's, about the usage report. Never filled in for them. */
	usage: "" | "yes" | "no";
};

const blank: Answers = {
	profile: {
		name: "",
		// Where the picker opens: an adult's birth year, not today.
		birthDate: format(subYears(new Date(), 18), "yyyy-MM-dd"),
		sex: "",
		body: { weightKg: "", heightCm: "" },
	},
	requests: [],
	usage: "",
};

const STEPS = [
	{
		id: "name",
		get q() {
			return t("connect.onboarding.questions.name");
		},
		fields: ["profile.name"],
	},
	{
		id: "birth",
		get q() {
			return t("connect.onboarding.questions.birth");
		},
		fields: ["profile.birthDate"],
	},
	{
		id: "sex",
		get q() {
			return t("connect.onboarding.questions.sex");
		},
		fields: ["profile.sex"],
	},
	{
		id: "body",
		get q() {
			return t("connect.onboarding.questions.body");
		},
		fields: ["profile.body.weightKg", "profile.body.heightCm"],
	},
	{
		id: "integrations",
		get q() {
			return t("connect.onboarding.questions.integrations");
		},
		fields: [],
	},
	{
		id: "usage",
		get q() {
			return t("connect.onboarding.questions.usage");
		},
		fields: ["usage"],
	},
] as const;
type Step = (typeof STEPS)[number];

const today = () => new Date().toISOString().slice(0, 10);

/** A number in [min, max], or empty: weight and height are optional. */
const range =
	(
		min: number,
		max: number,
		error: (limits: { min: number; max: number }) => string,
	) =>
	({ value }: { value: string }) => {
		if (value === "") return undefined;
		const n = Number(value);
		return n >= min && n <= max ? undefined : error({ min, max });
	};

/**
 * Is the "not listed" one actually listed? Local today; shaped as an async
 * check so a server lookup can replace it.
 */
async function alreadyListed(name: string, signal: AbortSignal) {
	await new Promise((r) => setTimeout(r, 300));
	if (signal.aborted) return undefined;
	const q = name.toLowerCase();
	if (q.includes("noop")) return t("connect.onboarding.noopListed");
	const hit = VENDORS.find((v) => q.includes(v.name.toLowerCase()));
	return hit
		? t("connect.onboarding.alreadyListed", { name: hit.name })
		: undefined;
}

function Unofficial() {
	return (
		<span className="ml-2 rounded-full bg-warn-tint px-2 py-0.5 text-xs font-semibold text-warn-ink">
			{t("connect.unofficial")}
		</span>
	);
}

/* ---------------- the answers: one TanStack Form ---------------- */

function useAnswersForm(defaultValues: Answers) {
	return useAppForm({ defaultValues });
}
type AnswersForm = ReturnType<typeof useAnswersForm>;

function AnswerStep({ form, id }: { form: AnswersForm; id: Step["id"] }) {
	if (id === "name")
		return (
			<form.AppField
				name="profile.name"
				validators={{
					onChange: ({ value }) =>
						value.trim() ? undefined : t("connect.onboarding.nameMissing"),
				}}
			>
				{(f) => (
					<f.TextField
						label={t("connect.onboarding.name")}
						autoFocus
						autoComplete="given-name"
					/>
				)}
			</form.AppField>
		);
	if (id === "birth")
		return (
			<form.AppField
				name="profile.birthDate"
				validators={{
					onChange: ({ value }) =>
						!value
							? t("connect.onboarding.birthDateMissing")
							: value > today()
								? t("connect.onboarding.birthDateFuture")
								: undefined,
				}}
			>
				{(f) => (
					<f.DateField
						label={t("connect.onboarding.birthDate")}
						hint={t("connect.onboarding.birthDateHint")}
						max={today()}
						yearPicker
					/>
				)}
			</form.AppField>
		);
	if (id === "sex")
		return (
			<form.AppField
				name="profile.sex"
				validators={{
					onChange: ({ value }) =>
						value ? undefined : t("connect.onboarding.sexMissing"),
				}}
			>
				{(f) => (
					<f.ChoiceField
						label={t("connect.onboarding.sex")}
						hint={t("connect.onboarding.sexHint")}
						options={[
							{ value: "female", title: t("common.female") },
							{ value: "male", title: t("common.male") },
						]}
					/>
				)}
			</form.AppField>
		);
	if (id === "body")
		return (
			<div className="grid gap-4 sm:grid-cols-2">
				<form.AppField
					name="profile.body.weightKg"
					validators={{
						onChange: range(20, 400, (limits) =>
							t("connect.onboarding.weightRange", limits),
						),
					}}
				>
					{(f) => (
						<f.NumberField
							label={t("connect.onboarding.weight")}
							unit="kg"
							hint={t("connect.onboarding.optional")}
						/>
					)}
				</form.AppField>
				<form.AppField
					name="profile.body.heightCm"
					validators={{
						onChange: range(50, 250, (limits) =>
							t("connect.onboarding.heightRange", limits),
						),
					}}
				>
					{(f) => (
						<f.NumberField
							label={t("connect.onboarding.height")}
							unit="cm"
							hint={t("connect.onboarding.optional")}
						/>
					)}
				</form.AppField>
			</div>
		);
	if (id === "usage")
		return (
			<>
				<p className="pb-4 text-muted-foreground">
					{t("connect.onboarding.usageAbout")}{" "}
					<a
						href={`${docsUrl("operations")}#usage-report`}
						target="_blank"
						rel="noreferrer"
						className="text-foreground underline underline-offset-4"
					>
						{t("connect.onboarding.usageDocs")}
					</a>
				</p>
				<form.AppField
					name="usage"
					validators={{
						onChange: ({ value }) =>
							value ? undefined : t("connect.onboarding.usageMissing"),
					}}
				>
					{(f) => (
						<f.ChoiceField
							label={t("connect.onboarding.questions.usage")}
							hint={t("connect.onboarding.usageHint")}
							options={[
								{ value: "yes", title: t("connect.onboarding.usageYes") },
								{ value: "no", title: t("connect.onboarding.usageNo") },
							]}
						/>
					)}
				</form.AppField>
			</>
		);
	return null;
}

/** Continue: validate only this step's fields (and any requests), go on if they pass. */
async function validateStep(form: AnswersForm, step: Step) {
	const own: string[] = [...step.fields];
	if (step.id === "integrations")
		form.state.values.requests.forEach((_, i) => {
			own.push(`requests[${i}].name`);
		});
	const fields = own as Parameters<AnswersForm["validateField"]>[0][];
	for (const name of fields)
		form.setFieldMeta(name, (m) => ({
			...m,
			isTouched: true,
			isBlurred: true,
		}));
	await Promise.all(fields.map((name) => form.validateField(name, "change")));
	// Wait out a debounced async check (the "not listed" lookup) before deciding.
	while (form.state.isValidating) await new Promise((r) => setTimeout(r, 50));
	return fields.every((name) => !form.getFieldMeta(name)?.errors.some(Boolean));
}

/* ---------------- the integrations list ---------------- */

function IntegrationRow({
	name,
	badge,
	note,
	status,
	onClick,
}: {
	name: string;
	badge?: React.ReactNode;
	note: React.ReactNode;
	status?: React.ReactNode;
	onClick?: () => void;
}) {
	const connected = Boolean(status);
	const body = (
		<>
			<span className="flex-1">
				<span className="font-semibold">{name}</span>
				{badge}
				<span className="block text-sm text-muted-foreground">
					{status ?? note}
				</span>
			</span>
			{connected ? (
				<span className="flex size-8 items-center justify-center rounded-full bg-good text-background">
					<Check className="size-4" />
				</span>
			) : (
				<ChevronRight className="size-5 text-muted-foreground" />
			)}
		</>
	);
	const cls =
		"flex w-full items-center gap-3 rounded-2xl border p-4 text-left transition-colors";
	return connected ? (
		<div className={cn(cls, "border-good/40 bg-good/10")}>{body}</div>
	) : (
		<button
			type="button"
			onClick={onClick}
			className={cn(
				cls,
				"border-border hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
			)}
		>
			{body}
		</button>
	);
}

function IntegrationsStep({
	form,
	connected,
	onPick,
}: {
	form: AnswersForm;
	connected: Set<string>;
	onPick: (vendor: Vendor) => void;
}) {
	return (
		<div className="flex flex-col gap-3">
			{VENDORS.map((v) => (
				<IntegrationRow
					key={v.id}
					name={v.name}
					badge={v.id === "garmin" ? <Unofficial /> : null}
					note={v.note}
					status={
						connected.has(v.id) ? t("connect.onboarding.connected") : undefined
					}
					onClick={() => onPick(v.id)}
				/>
			))}
			<form.AppField name="requests" mode="array">
				{(list) => (
					<>
						{list.state.value.map((_, i) => (
							<div
								key={i}
								className="relative rounded-2xl border border-border p-4 pb-1"
							>
								<form.AppField
									name={`requests[${i}].name`}
									validators={{
										onChange: ({ value }) =>
											!value.trim()
												? t("connect.onboarding.notListedMissing")
												: value.length > 120
													? t("connect.onboarding.notListedLong")
													: undefined,
										onChangeAsyncDebounceMs: 400,
										onChangeAsync: ({ value, signal }) =>
											alreadyListed(value, signal),
									}}
								>
									{(f) => (
										<f.TextField
											label={t("connect.onboarding.notListed")}
											placeholder={t("connect.onboarding.notListedExample")}
											hint={t("connect.onboarding.notListedHint")}
											autoFocus
										/>
									)}
								</form.AppField>
								<button
									type="button"
									aria-label={t("connect.onboarding.removeRequest")}
									onClick={() => list.removeValue(i)}
									className="absolute top-3 right-3 rounded-full p-1 text-muted-foreground hover:bg-muted"
								>
									<X className="size-4" />
								</button>
							</div>
						))}
						<button
							type="button"
							onClick={() => list.pushValue({ name: "" })}
							className="flex items-center gap-2 self-start rounded-full px-1 py-2 text-sm font-semibold text-primary hover:underline"
						>
							<Plus className="size-4" />
							{t("connect.onboarding.notListed")}
						</button>
					</>
				)}
			</form.AppField>
		</div>
	);
}

/* ---------------- connecting one ---------------- */

function GarminForm({
	onConnected,
	onCancel,
}: {
	onConnected: () => void;
	onCancel: () => void;
}) {
	const connect = useConnectGarmin();
	const form = useAppForm({
		defaultValues: {
			email: "",
			password: "",
		},
		onSubmit: async ({ value }) => {
			await connect
				.mutateAsync({
					email: value.email,
					password: value.password,
				})
				.then(onConnected, () => {});
		},
	});
	return (
		<form
			noValidate
			className="flex flex-col gap-2"
			onSubmit={(e) => {
				e.preventDefault();
				void form.handleSubmit();
			}}
		>
			<p className="mb-4 text-muted-foreground">
				{t("connect.onboarding.garminAbout")} <Unofficial />
			</p>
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
						label={t("connect.onboarding.garminEmail")}
						type="email"
						autoComplete="email"
						autoFocus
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
						label={t("connect.onboarding.garminPassword")}
						type="password"
						autoComplete="current-password"
					/>
				)}
			</form.AppField>
			<p className="text-sm text-muted-foreground">
				{t("connect.importsHistory")}
			</p>
			{connect.error && (
				<p role="alert" className="text-sm text-destructive">
					{connect.error.message}
				</p>
			)}
			<div className="flex items-center justify-between gap-3 pt-2">
				<Button type="button" variant="ghost" onClick={onCancel}>
					{t("common.back")}
				</Button>
				<form.AppForm>
					<form.SubmitButton
						pendingLabel={t("connect.onboarding.connecting")}
						className="px-6"
					>
						{t("connect.garmin.connectTitle")}
					</form.SubmitButton>
				</form.AppForm>
			</div>
		</form>
	);
}

function ConnectScreen({
	vendor,
	configured,
	onConnected,
	onCancel,
}: {
	vendor: Vendor;
	/** Whether this install has the vendor set up; WHOOP always is. */
	configured: boolean;
	onConnected: () => void;
	onCancel: () => void;
}) {
	const withings = useConnectWithings({
		onSuccess: ({ url }) => {
			sessionStorage.setItem(WITHINGS_RETURN_KEY, "/onboarding");
			window.location.href = url;
		},
	});
	const whoop = useImportWhoop({ onSuccess: onConnected });
	const back = (
		<Button type="button" variant="ghost" onClick={onCancel}>
			{t("common.back")}
		</Button>
	);

	if (vendor !== "whoop" && !configured)
		return (
			<div className="flex flex-col gap-6">
				{notSetUp[vendor]}
				<div>{back}</div>
			</div>
		);
	if (vendor === "garmin")
		return <GarminForm onConnected={onConnected} onCancel={onCancel} />;
	const error = (vendor === "withings" ? withings : whoop).error;
	if (vendor === "withings")
		return (
			<div className="flex flex-col gap-6">
				<p className="text-muted-foreground">
					{t("connect.onboarding.withingsAbout")}
				</p>
				{error && (
					<p role="alert" className="text-sm text-destructive">
						{error.message}
					</p>
				)}
				<div className="flex items-center justify-between gap-3">
					{back}
					<Button
						onClick={() => withings.mutate()}
						disabled={withings.isPending}
						className="px-6"
					>
						{withings.isPending
							? t("connect.onboarding.connecting")
							: t("connect.onboarding.withingsContinue")}
					</Button>
				</div>
			</div>
		);
	return (
		<div className="flex flex-col gap-6">
			<p className="text-muted-foreground">
				{t("connect.onboarding.whoopAbout")}
			</p>
			<label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border border-dashed border-input p-8 text-center text-muted-foreground hover:bg-muted/50 has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50">
				<Upload className="size-5" />
				{whoop.isPending
					? t("connect.onboarding.whoopImporting")
					: t("connect.onboarding.whoopChoose")}
				<input
					type="file"
					accept=".zip,application/zip"
					className="sr-only"
					disabled={whoop.isPending}
					onChange={(e) => {
						const file = e.target.files?.[0];
						if (file) whoop.mutate(file);
					}}
				/>
			</label>
			{error && (
				<p role="alert" className="text-sm text-destructive">
					{error.message}
				</p>
			)}
			<div>{back}</div>
		</div>
	);
}

/* ---------------- the page ---------------- */

function RouteComponent() {
	const { data: session, isFetched: knowsWho } = useQuery(sessionOptions);
	const { data: me } = useQuery({
		...meOptions,
		enabled: session?.status === "signed-in",
	});
	const owner = session?.status === "signed-in" && session.user.owner;
	const usage = useQuery({ ...usageReportOptions, enabled: owner });
	if (session && session.status !== "signed-in") return <SignIn />;
	// Once shown, the form stays: what they typed goes with it. So this waits for
	// first answers only (isFetched), not for a failed one being asked again.
	if (!me || !knowsWho || (owner && !usage.isFetched)) return null;
	// Nothing to ask anyone but the owner, or with TILLIA_DO_NOT_TRACK.
	const asks = owner && usage.data && !usage.data.doNotTrack;
	const allowed = usage.data?.on;
	return (
		<Onboarding
			asksUsage={Boolean(asks)}
			answers={{
				...blank,
				usage: allowed == null ? "" : allowed ? "yes" : "no",
				profile: {
					...blank.profile,
					name: me.name ?? "",
					birthDate: me.birthDate ?? blank.profile.birthDate,
					sex: me.sex ?? "",
				},
			}}
		/>
	);
}

function Onboarding({
	answers,
	asksUsage,
}: {
	answers: Answers;
	asksUsage: boolean;
}) {
	const search = Route.useSearch();
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	// Held once: a new defaultValues object each render would reset the form.
	const [initial] = useState(answers);
	const form = useAnswersForm(initial);
	// As is the list: a step must not go or come while someone is on it.
	const [steps] = useState(() =>
		STEPS.filter((s) => s.id !== "usage" || asksUsage),
	);
	const last = steps.length - 1;
	const [step, setStep] = useState(
		search.step === "integrations"
			? steps.findIndex((s) => s.id === "integrations")
			: 0,
	);
	const current = steps[step] ?? STEPS[0];
	const [connecting, setConnecting] = useState<Vendor | null>(null);
	const [saveError, setSaveError] = useState<string>();
	const updateMe = useUpdateMe();
	const saveBody = useSaveBody();
	const allowUsage = useAllowUsageReport();
	// What the body step last saved: going back and on again doesn't add the
	// same readings twice.
	const savedBody = useRef("");
	const { integrations } = useIntegrations();
	const { data: instance } = useQuery(instanceOptions);
	const connected = new Set(integrations?.map((i) => i.vendor) ?? []);

	const title = connecting
		? t("connect.onboarding.connectName", { name: vendorName(connecting) })
		: current.q;

	/** This step's answers, saved to the profile. */
	const save = async () => {
		const { profile, usage } = form.state.values;
		const { id } = current;
		if (id === "name")
			await updateMe.mutateAsync({ name: profile.name.trim() });
		if (id === "birth")
			await updateMe.mutateAsync({ birthDate: profile.birthDate });
		if (id === "sex" && profile.sex)
			await updateMe.mutateAsync({ sex: profile.sex });
		if (id === "body") {
			const { weightKg, heightCm } = profile.body;
			const key = `${weightKg}|${heightCm}`;
			if ((weightKg || heightCm) && key !== savedBody.current) {
				await saveBody.mutateAsync({
					weightKg: weightKg ? Number(weightKg) : undefined,
					heightCm: heightCm ? Number(heightCm) : undefined,
				});
				savedBody.current = key;
			}
		}
		if (id === "usage") await allowUsage.mutateAsync(usage === "yes");
		if (step === last) {
			await updateMe.mutateAsync({ onboarded: true });
			await queryClient.invalidateQueries({ queryKey: ["me"] });
		}
	};

	const next = async () => {
		if (!(await validateStep(form, current))) return;
		setSaveError(undefined);
		try {
			await save();
		} catch {
			setSaveError(t("connect.onboarding.saveFailed", { app: APP_NAME }));
			return;
		}
		if (step === last) void navigate({ to: "/home" });
		else setStep(step + 1);
	};
	const saving =
		updateMe.isPending || saveBody.isPending || allowUsage.isPending;

	return (
		<div className="front-door min-h-svh [&_[data-slot=button]]:!h-[46px] [&_[data-slot=button]]:!px-5 [&_[data-slot=input]]:!h-11 [&_[data-slot=input]]:!px-4">
			{/* The question on the landing page's sky; two lines' room, so the
			    answers below don't move from step to step. */}
			<div className="bg-sky pt-[env(safe-area-inset-top)] text-cloud">
				<div className="mx-auto flex h-60 max-w-xl flex-col justify-between px-6 py-8">
					<div className="flex items-center justify-between">
						<span className="title flex items-center gap-2.5 text-2xl">
							<BrandMark mono className="size-6" />
							{APP_NAME}
						</span>
						{/* A petal per step: the last one completes the flower. */}
						<span className="flex items-center gap-2 text-sm tabular-nums">
							<Flower
								petals={steps.length === 6 ? 6 : 5}
								filled={step + 1}
								className="size-7"
							/>
							{t("connect.onboarding.step", {
								n: step + 1,
								total: steps.length,
							})}
						</span>
					</div>
					<h1 className="title text-[34px] leading-[1.1]">{title}</h1>
				</div>
			</div>
			<div className="mx-auto max-w-xl px-6 py-8">
				<main>
					{connecting ? (
						<ConnectScreen
							key={connecting}
							vendor={connecting}
							configured={Boolean(instance?.[connecting])}
							onCancel={() => setConnecting(null)}
							onConnected={() => {
								void queryClient.invalidateQueries();
								setConnecting(null);
							}}
						/>
					) : (
						<form
							noValidate
							onSubmit={(e) => {
								e.preventDefault();
								void next();
							}}
						>
							{current.id === "integrations" ? (
								<IntegrationsStep
									form={form}
									connected={connected}
									onPick={setConnecting}
								/>
							) : (
								<AnswerStep form={form} id={current.id} />
							)}
							{saveError && (
								<p role="alert" className="pt-4 text-sm text-destructive">
									{saveError}
								</p>
							)}
							<div className="flex items-center justify-between gap-3 pt-6">
								{step > 0 ? (
									<Button
										type="button"
										variant="ghost"
										onClick={() => setStep(step - 1)}
									>
										{t("common.back")}
									</Button>
								) : (
									<span />
								)}
								<form.Subscribe selector={(s) => s.isValidating}>
									{(validating) => (
										<Button
											type="submit"
											className="px-8"
											disabled={validating || saving}
											variant={
												current.id === "integrations" && connected.size === 0
													? "outline"
													: "default"
											}
										>
											{current.id === "integrations" && connected.size === 0
												? t("connect.onboarding.skip")
												: step === last
													? t("connect.onboarding.finish")
													: t("connect.onboarding.continue")}
										</Button>
									)}
								</form.Subscribe>
							</div>
						</form>
					)}
				</main>
			</div>
		</div>
	);
}
