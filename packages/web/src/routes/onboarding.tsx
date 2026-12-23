// First-run onboarding: name, birth date, sex, weight and height, then the
// integrations to connect. Each step saves as the member continues, so
// leaving halfway keeps what they answered. Finishing or skipping marks it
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
import { BrandMark } from "@/components/brand-mark";
import { Flower } from "@/components/flower";
import { useAppForm } from "@/components/form";
import { notSetUp, type Vendor } from "@/components/integrations";
import { SignIn } from "@/components/sign-in";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@/lib/brand";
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
	{ id: "garmin", name: "Garmin", note: "Workouts, sleep and heart data" },
	{
		id: "withings",
		name: "Withings",
		note: "Weight, blood pressure and sleep",
	},
	{
		id: "whoop",
		name: "WHOOP",
		note: "Recovery, strain and sleep from an export. Also works with NOOP",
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
};

const STEPS = [
	{ id: "name", q: "What should we call you?", fields: ["profile.name"] },
	{ id: "birth", q: "When were you born?", fields: ["profile.birthDate"] },
	{ id: "sex", q: "What's your sex?", fields: ["profile.sex"] },
	{
		id: "body",
		q: "Your weight and height",
		fields: ["profile.body.weightKg", "profile.body.heightCm"],
	},
	{
		id: "integrations",
		q: "Which integrations do you want to use?",
		fields: [],
	},
] as const;
const LAST = STEPS.length - 1;

const today = () => new Date().toISOString().slice(0, 10);

/** A number in [min, max], or empty: weight and height are optional. */
const range =
	(what: string, min: number, max: number, unit: string) =>
	({ value }: { value: string }) => {
		if (value === "") return undefined;
		const n = Number(value);
		return n >= min && n <= max
			? undefined
			: `${what} should be between ${min} and ${max} ${unit}`;
	};

/**
 * Is the "not listed" one actually listed? Local today; shaped as an async
 * check so a server lookup can replace it.
 */
async function alreadyListed(name: string, signal: AbortSignal) {
	await new Promise((r) => setTimeout(r, 300));
	if (signal.aborted) return undefined;
	const q = name.toLowerCase();
	if (q.includes("noop"))
		return "WHOOP takes NOOP exports and is already listed above";
	const hit = VENDORS.find((v) => q.includes(v.name.toLowerCase()));
	return hit ? `${hit.name} is already listed above` : undefined;
}

function Unofficial() {
	return (
		<span className="ml-2 rounded-full bg-warn-tint px-2 py-0.5 text-xs font-semibold text-warn-ink">
			Unofficial
		</span>
	);
}

/* ---------------- the answers: one TanStack Form ---------------- */

function useAnswersForm(defaultValues: Answers) {
	return useAppForm({ defaultValues });
}
type AnswersForm = ReturnType<typeof useAnswersForm>;

function AnswerStep({ form, step }: { form: AnswersForm; step: number }) {
	const id = STEPS[step]?.id;
	if (id === "name")
		return (
			<form.AppField
				name="profile.name"
				validators={{
					onChange: ({ value }) =>
						value.trim() ? undefined : "Tell us what to call you",
				}}
			>
				{(f) => (
					<f.TextField label="Name" autoFocus autoComplete="given-name" />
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
							? "Pick your birth date"
							: value > today()
								? "That's in the future"
								: undefined,
				}}
			>
				{(f) => (
					<f.DateField
						label="Birth date"
						hint="Some reference ranges depend on your age."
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
					onChange: ({ value }) => (value ? undefined : "Pick one"),
				}}
			>
				{(f) => (
					<f.ChoiceField
						label="Sex"
						hint="Used for reference ranges, like body fat, and for cycle tracking."
						options={[
							{ value: "female", title: "Female" },
							{ value: "male", title: "Male" },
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
					validators={{ onChange: range("Weight", 20, 400, "kg") }}
				>
					{(f) => <f.NumberField label="Weight" unit="kg" hint="Optional" />}
				</form.AppField>
				<form.AppField
					name="profile.body.heightCm"
					validators={{ onChange: range("Height", 50, 250, "cm") }}
				>
					{(f) => <f.NumberField label="Height" unit="cm" hint="Optional" />}
				</form.AppField>
			</div>
		);
	return null;
}

/** Continue: validate only this step's fields (and any requests), go on if they pass. */
async function validateStep(form: AnswersForm, step: number) {
	const own: string[] = [...(STEPS[step]?.fields ?? [])];
	if (step === LAST)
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

/* ---------------- step 5: the integrations list ---------------- */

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
					status={connected.has(v.id) ? "Connected" : undefined}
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
												? "Which one?"
												: value.length > 120
													? "Keep it under 120 characters"
													: undefined,
										onChangeAsyncDebounceMs: 400,
										onChangeAsync: ({ value, signal }) =>
											alreadyListed(value, signal),
									}}
								>
									{(f) => (
										<f.TextField
											label="Integration not listed"
											placeholder="Oura, Apple Health, Polar…"
											hint="Only to see what people want; nothing is saved yet."
											autoFocus
										/>
									)}
								</form.AppField>
								<button
									type="button"
									aria-label="Remove"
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
							Integration not listed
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
				Sign in with your Garmin Connect account. It's stored encrypted on this
				server. <Unofficial />
			</p>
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
						label="Garmin email"
						type="email"
						autoComplete="email"
						autoFocus
					/>
				)}
			</form.AppField>
			<form.AppField
				name="password"
				validators={{
					onBlur: ({ value }) => (value ? undefined : "Enter your password"),
				}}
			>
				{(f) => (
					<f.TextField
						label="Garmin password"
						type="password"
						autoComplete="current-password"
					/>
				)}
			</form.AppField>
			<p className="text-sm text-muted-foreground">
				We import your history newest first, month by month, until we reach a
				year with nothing in it. It runs in the background.
			</p>
			{connect.error && (
				<p role="alert" className="text-sm text-destructive">
					{connect.error.message}
				</p>
			)}
			<div className="flex items-center justify-between gap-3 pt-2">
				<Button type="button" variant="ghost" onClick={onCancel}>
					Back
				</Button>
				<form.AppForm>
					<form.SubmitButton pendingLabel="Connecting…" className="px-6">
						Connect Garmin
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
			Back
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
					You'll sign in on Withings' site and come straight back here.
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
						{withings.isPending ? "Connecting…" : "Continue to Withings"}
					</Button>
				</div>
			</div>
		);
	return (
		<div className="flex flex-col gap-6">
			<p className="text-muted-foreground">
				Export your data from WHOOP's app (App Settings, Data Export) or NOOP
				(Settings, Backup &amp; restore, Export CSV), and choose the zip as it
				is.
			</p>
			<label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border border-dashed border-input p-8 text-center text-muted-foreground hover:bg-muted/50 has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50">
				<Upload className="size-5" />
				{whoop.isPending
					? "Importing the export…"
					: "Choose a WHOOP or NOOP export (.zip)"}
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
	const { data: session } = useQuery(sessionOptions);
	const { data: me } = useQuery({
		...meOptions,
		enabled: session?.status === "signed-in",
	});
	if (session && session.status !== "signed-in") return <SignIn />;
	if (!me) return null;
	return (
		<Onboarding
			answers={{
				...blank,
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

function Onboarding({ answers }: { answers: Answers }) {
	const search = Route.useSearch();
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	// Held once: a new defaultValues object each render would reset the form.
	const [initial] = useState(answers);
	const form = useAnswersForm(initial);
	const [step, setStep] = useState(search.step === "integrations" ? LAST : 0);
	const [connecting, setConnecting] = useState<Vendor | null>(null);
	const [saveError, setSaveError] = useState<string>();
	const updateMe = useUpdateMe();
	const saveBody = useSaveBody();
	// What the body step last saved: going back and on again doesn't add the
	// same readings twice.
	const savedBody = useRef("");
	const { integrations } = useIntegrations();
	const { data: instance } = useQuery(instanceOptions);
	const connected = new Set(integrations?.map((i) => i.vendor) ?? []);

	const title = connecting
		? `Connect ${vendorName(connecting)}`
		: STEPS[step]?.q;

	/** This step's answers, saved to the profile. */
	const save = async () => {
		const { profile } = form.state.values;
		const id = STEPS[step]?.id;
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
		if (id === "integrations") {
			await updateMe.mutateAsync({ onboarded: true });
			await queryClient.invalidateQueries({ queryKey: ["me"] });
		}
	};

	const next = async () => {
		if (!(await validateStep(form, step))) return;
		setSaveError(undefined);
		try {
			await save();
		} catch {
			setSaveError(
				`Couldn't save that. Check ${APP_NAME} is reachable and try again.`,
			);
			return;
		}
		if (step === LAST) void navigate({ to: "/home" });
		else setStep(step + 1);
	};
	const saving = updateMe.isPending || saveBody.isPending;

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
							<Flower petals={5} filled={step + 1} className="size-7" />
							{step + 1} of {STEPS.length}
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
							{step === LAST ? (
								<IntegrationsStep
									form={form}
									connected={connected}
									onPick={setConnecting}
								/>
							) : (
								<AnswerStep form={form} step={step} />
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
										Back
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
												step === LAST && connected.size === 0
													? "outline"
													: "default"
											}
										>
											{step < LAST
												? "Continue"
												: connected.size > 0
													? "Go to the dashboard"
													: "Skip for now"}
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
