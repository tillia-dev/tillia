import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
	Check,
	ChevronDown,
	Copy,
	ExternalLink,
	LineChart,
	RotateCw,
	Trash2,
	TriangleAlert,
	X,
} from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import {
	type DocumentDetail,
	documentOptions,
	type LabResult,
	useAcceptAll,
	useDeleteDocument,
	useDeleteResult,
	useRetryDocument,
	useUpdateDocument,
	useUpdateResult,
} from "@/api/documents.query";
import { instanceOptions } from "@/api/instance.query";
import { type CatalogueEntry, catalogueOptions } from "@/api/labs.query";
import { BackButton } from "@/components/back-button";
import { FlagChip } from "@/components/lab-range";
import { NativeSelect } from "@/components/native-select";
import { ReadingNotSetUp } from "@/components/not-set-up";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { t } from "@/i18n";
import { KIND_LABELS, KINDS } from "@/lib/documents";
import { isLowConfidence } from "@/lib/labs";

export const Route = createFileRoute("/_dash/records_/$documentId")({
	component: RouteComponent,
});

function RouteComponent() {
	const { documentId } = Route.useParams();
	const {
		data: doc,
		isPending,
		isError,
		error,
	} = useQuery(documentOptions(documentId));

	if (isPending)
		return (
			<div className="flex flex-col gap-4">
				<Skeleton className="h-10 w-64" />
				<div className="grid gap-6 lg:grid-cols-2">
					<Skeleton className="h-[60dvh] rounded-3xl" />
					<Skeleton className="h-80 rounded-3xl" />
				</div>
			</div>
		);
	if (isError || !doc)
		return (
			<div className="flex flex-col gap-4">
				<BackButton />
				<p className="text-muted-foreground">
					{error?.message ?? t("records.document.notFound")}
				</p>
			</div>
		);

	return (
		<div className="flex flex-col gap-6">
			<div className="flex items-center gap-2">
				<BackButton />
				<h2 className="ml-2 line-clamp-2 min-w-0 flex-1 title-page">
					{doc.title}
				</h2>
				<DeleteDocument id={doc.id} title={doc.title} />
			</div>
			<StatusBanner doc={doc} />
			<div className="grid items-start gap-6 lg:grid-cols-[5fr_6fr]">
				<Original doc={doc} />
				<div className="flex min-w-0 flex-col gap-6">
					{/* Remounts when the server's copy changes: the fields start
					    from what was saved. */}
					<DetailsForm
						key={`${doc.title}|${doc.kind}|${doc.documentDate}|${doc.labName}|${doc.notes}`}
						doc={doc}
					/>
					{(doc.kind === "lab" || doc.results.length > 0) && (
						<Results doc={doc} />
					)}
					{doc.text && <ExtractedText text={doc.text} />}
					<div className="flex flex-wrap items-center justify-between gap-2">
						<p className="text-xs text-muted-foreground">
							{t("records.document.disclaimer")}
						</p>
						{(doc.status === "done" || doc.status === "needs-review") && (
							<ReadAgain id={doc.id} />
						)}
					</div>
				</div>
			</div>
		</div>
	);
}

function StatusBanner({ doc }: { doc: DocumentDetail }) {
	const retry = useRetryDocument();
	const { data: instance } = useQuery(instanceOptions);
	// Nothing will read it: what reading would do, and where to set it up.
	if (doc.status === "uploaded" && instance?.documentAi === false)
		return <ReadingNotSetUp className="rounded-2xl" />;
	let content: ReactNode = null;
	if (doc.status === "uploaded" || doc.status === "reading")
		content = (
			<>
				<Spinner className="mt-0.5 size-4 shrink-0 motion-reduce:animate-none" />
				<div className="flex flex-col gap-1">
					<span className="font-medium">
						{doc.status === "reading"
							? t("records.document.reading")
							: t("records.document.waiting")}
					</span>
					<span className="text-muted-foreground">
						{/* `error` here is a hint (no reader set up, say), not a failure. */}
						{doc.error ?? t("records.document.updatesItself")}
					</span>
				</div>
			</>
		);
	else if (doc.status === "failed")
		content = (
			<>
				<TriangleAlert className="mt-0.5 size-4 shrink-0 text-warn" />
				<div className="flex flex-1 flex-col gap-1">
					<span className="font-medium">
						{t("records.document.couldntRead")}
					</span>
					{doc.error && (
						<span className="text-muted-foreground">{doc.error}</span>
					)}
				</div>
				<Button
					variant="outline"
					size="sm"
					disabled={retry.isPending}
					onClick={() => retry.mutate(doc.id)}
				>
					<RotateCw />
					{t("records.retry")}
				</Button>
			</>
		);
	return (
		<div aria-live="polite">
			{content && (
				<div className="flex items-start gap-3 rounded-2xl bg-muted/60 px-4 py-3 text-sm">
					{content}
				</div>
			)}
		</div>
	);
}

/**
 * A PDF as a blob: URL. The edge sends `X-Frame-Options: DENY` on every
 * response, so the file itself can't sit in a frame, even of this page; a
 * blob has no headers. The fetch carries the session cookie like any call.
 */
function usePdfBlob(src: string, enabled: boolean) {
	const [url, setUrl] = useState<string | null>(null);
	useEffect(() => {
		if (!enabled) return;
		let made: string | undefined;
		let cancelled = false;
		fetch(src)
			.then((res) => (res.ok ? res.blob() : Promise.reject(res.status)))
			.then((blob) => {
				if (cancelled) return;
				made = URL.createObjectURL(blob);
				setUrl(made);
			})
			.catch(() => setUrl(null));
		return () => {
			cancelled = true;
			if (made) URL.revokeObjectURL(made);
		};
	}, [src, enabled]);
	return url;
}

function Original({ doc }: { doc: DocumentDetail }) {
	const src = `/api/documents/${doc.id}/file`;
	const isPdf = doc.mime === "application/pdf";
	const pdf = usePdfBlob(src, isPdf);
	return (
		<div className="flex flex-col gap-2 lg:sticky lg:top-4">
			<div className="overflow-hidden rounded-3xl bg-muted ring-1 ring-foreground/10">
				{isPdf ? (
					pdf ? (
						<iframe
							src={pdf}
							title={t("records.document.original", { title: doc.title })}
							className="h-[60dvh] w-full lg:h-[calc(100dvh-10rem)]"
						/>
					) : (
						<div className="grid h-[60dvh] w-full place-items-center text-sm text-muted-foreground lg:h-[calc(100dvh-10rem)]">
							{t("records.document.loadingOriginal")}
						</div>
					)
				) : (
					<img
						src={src}
						alt={t("records.document.original", { title: doc.title })}
						className="h-[60dvh] w-full object-contain lg:h-[calc(100dvh-10rem)]"
					/>
				)}
			</div>
			<a
				href={src}
				target="_blank"
				rel="noopener"
				className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
			>
				<ExternalLink aria-hidden className="size-4" />
				{t("records.document.openInNewTab")}
				<span className="sr-only">({doc.filename})</span>
			</a>
		</div>
	);
}

function Field({
	label,
	htmlFor,
	children,
}: {
	label: string;
	htmlFor: string;
	children: ReactNode;
}) {
	return (
		<div className="flex flex-col gap-1.5">
			<label htmlFor={htmlFor} className="text-xs text-muted-foreground">
				{label}
			</label>
			{children}
		</div>
	);
}

/** Each field saves when it is left, if it changed. */
function DetailsForm({ doc }: { doc: DocumentDetail }) {
	const update = useUpdateDocument(doc.id);
	const [title, setTitle] = useState(doc.title);
	const [date, setDate] = useState(doc.documentDate ?? "");
	const [labName, setLabName] = useState(doc.labName ?? "");
	const [notes, setNotes] = useState(doc.notes ?? "");
	const id = (f: string) => `doc-${doc.id}-${f}`;

	return (
		<Card className="gap-4 rounded-3xl px-5">
			<Field label={t("records.document.title")} htmlFor={id("title")}>
				<Input
					id={id("title")}
					value={title}
					aria-invalid={!title.trim()}
					onChange={(e) => setTitle(e.target.value)}
					onBlur={() => {
						const t = title.trim();
						if (t && t !== doc.title) update.mutate({ title: t });
					}}
				/>
			</Field>
			<div className="grid gap-4 sm:grid-cols-2">
				<Field label={t("records.document.kind")} htmlFor={id("kind")}>
					<NativeSelect
						id={id("kind")}
						value={doc.kind}
						onChange={(e) =>
							update.mutate({ kind: e.target.value as DocumentDetail["kind"] })
						}
					>
						{KINDS.map((k) => (
							<option key={k} value={k}>
								{KIND_LABELS[k]}
							</option>
						))}
					</NativeSelect>
				</Field>
				<Field label={t("records.document.date")} htmlFor={id("date")}>
					<Input
						id={id("date")}
						type="date"
						value={date}
						onChange={(e) => setDate(e.target.value)}
						onBlur={() => {
							if (date !== (doc.documentDate ?? ""))
								update.mutate({ documentDate: date || null });
						}}
					/>
				</Field>
			</div>
			{doc.kind === "lab" && (
				<Field label={t("records.document.lab")} htmlFor={id("lab")}>
					<Input
						id={id("lab")}
						value={labName}
						onChange={(e) => setLabName(e.target.value)}
						onBlur={() => {
							if (labName.trim() !== (doc.labName ?? ""))
								update.mutate({ labName: labName.trim() || null });
						}}
					/>
				</Field>
			)}
			<Field label={t("records.document.notes")} htmlFor={id("notes")}>
				<Textarea
					id={id("notes")}
					value={notes}
					onChange={(e) => setNotes(e.target.value)}
					onBlur={() => {
						if (notes.trim() !== (doc.notes ?? ""))
							update.mutate({ notes: notes.trim() || null });
					}}
				/>
			</Field>
			<p aria-live="polite" className="min-h-4 text-xs text-muted-foreground">
				{update.isPending
					? t("records.saving")
					: update.isError
						? t("records.couldntSave", { message: update.error.message })
						: update.isSuccess
							? t("records.saved")
							: ""}
			</p>
		</Card>
	);
}

const groups = [
	{
		status: "pending",
		get title() {
			return t("records.results.toReview");
		},
	},
	{
		status: "accepted",
		get title() {
			return t("records.results.accepted");
		},
	},
	{
		status: "rejected",
		get title() {
			return t("records.results.rejected");
		},
	},
] as const;

function Results({ doc }: { doc: DocumentDetail }) {
	const acceptAll = useAcceptAll(doc.id);
	const { data: catalogue = [] } = useQuery(catalogueOptions);
	// What Accept all takes: the server skips the unmapped and undated.
	const ready = doc.results.filter(
		(r) => r.status === "pending" && r.markerKey && r.collectedAt,
	).length;
	const pending = doc.results.filter((r) => r.status === "pending").length;

	if (doc.results.length === 0)
		return doc.status === "done" || doc.status === "needs-review" ? (
			<p className="text-sm text-muted-foreground">
				{t("records.results.none")}
			</p>
		) : null;

	return (
		<section className="flex flex-col gap-4">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h3 className="title-section">{t("records.results.title")}</h3>
				{pending > 0 && (
					<Button
						disabled={ready === 0 || acceptAll.isPending}
						onClick={() => acceptAll.mutate()}
					>
						<Check />
						{ready < pending
							? t("records.results.acceptAllReady", { n: ready })
							: t("records.results.acceptAll")}
					</Button>
				)}
			</div>
			{pending > ready && (
				<p className="-mt-2 text-xs text-muted-foreground">
					{t("records.results.needsBoth")}
				</p>
			)}
			{acceptAll.isError && (
				<p className="text-sm text-muted-foreground">
					{t("records.results.couldntAccept", {
						message: acceptAll.error.message,
					})}
				</p>
			)}
			{groups.map(({ status, title }) => {
				const rows = doc.results.filter((r) => r.status === status);
				if (rows.length === 0) return null;
				return (
					<div key={status} className="flex flex-col gap-2">
						<h4 className="text-sm font-medium text-muted-foreground">
							{title} <span className="tabular-nums">({rows.length})</span>
						</h4>
						<Card className="gap-0 divide-y rounded-3xl py-0">
							{rows.map((r) => (
								<ResultRow key={r.id} result={r} catalogue={catalogue} />
							))}
						</Card>
					</div>
				);
			})}
		</section>
	);
}

const numberOrNull = (s: string) => {
	if (s.trim() === "") return null;
	const n = Number(s.replace(",", "."));
	return Number.isFinite(n) ? n : undefined;
};

/**
 * One value as read: what the report printed, and every field editable.
 * Each saves when left; Accept and Reject act on the whole row.
 */
function ResultRow({
	result,
	catalogue,
}: {
	result: LabResult;
	catalogue: CatalogueEntry[];
}) {
	const update = useUpdateResult();
	const remove = useDeleteResult();
	const [value, setValue] = useState(String(result.value));
	const [unit, setUnit] = useState(result.unit ?? "");
	const [low, setLow] = useState(result.refLow?.toString() ?? "");
	const [high, setHigh] = useState(result.refHigh?.toString() ?? "");
	const [date, setDate] = useState(result.collectedAt?.slice(0, 10) ?? "");
	const id = (f: string) => `result-${result.id}-${f}`;
	const save = (patch: Parameters<typeof update.mutate>[0]) =>
		update.mutate(patch);

	const parsedValue = numberOrNull(value);
	const parsedLow = numberOrNull(low);
	const parsedHigh = numberOrNull(high);
	const canAccept = result.markerKey !== null && result.collectedAt !== null;
	// A name the reader proposed for an analyte not in the catalogue: tracked
	// only if the person says so.
	const suggested =
		result.status === "pending" && result.markerKey === null
			? result.suggestedMarker
			: null;
	const [naming, setNaming] = useState(false);
	const [name, setName] = useState(suggested ?? "");
	/** Maps it to the member's own marker of that name, and accepts it when it has a date. */
	const track = (markerName: string) =>
		save({
			resultId: result.id,
			markerName,
			...(result.collectedAt ? { status: "accepted" as const } : {}),
		});
	const ownMarkers = catalogue.filter((m) => m.custom);

	return (
		<div className="flex flex-col gap-3 px-5 py-4">
			<div className="flex flex-wrap items-center gap-2">
				<span className="min-w-0 flex-1 font-medium">{result.label}</span>
				<FlagChip
					flag={result.flag}
					refLow={result.refLow}
					refHigh={result.refHigh}
				/>
			</div>
			{isLowConfidence(result.confidence) && (
				<p className="-mt-1 flex items-center gap-1.5 text-xs text-warn-ink">
					<TriangleAlert aria-hidden className="size-3.5 shrink-0" />
					{t("records.results.lowConfidence")}
				</p>
			)}
			<div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
				<div className="col-span-2 sm:col-span-3">
					<Field label={t("records.results.marker")} htmlFor={id("marker")}>
						<NativeSelect
							id={id("marker")}
							value={result.markerKey ?? ""}
							onChange={(e) =>
								save({ resultId: result.id, markerKey: e.target.value || null })
							}
						>
							<option value="">{t("records.results.notMapped")}</option>
							{catalogue
								.filter((m) => !m.custom)
								.map((m) => (
									<option key={m.key} value={m.key}>
										{m.name} ({m.unit})
									</option>
								))}
							{ownMarkers.length > 0 && (
								<optgroup label={t("records.results.yourMarkers")}>
									{ownMarkers.map((m) => (
										<option key={m.key} value={m.key}>
											{m.name} ({m.unit})
										</option>
									))}
								</optgroup>
							)}
						</NativeSelect>
					</Field>
					{suggested && (
						<p className="mt-1.5 text-xs text-muted-foreground">
							{t.rich("records.results.suggested", {
								name: suggested,
								b: (chunks) => (
									<span className="font-medium text-foreground">{chunks}</span>
								),
							})}
						</p>
					)}
				</div>
				<Field label={t("records.results.value")} htmlFor={id("value")}>
					<Input
						id={id("value")}
						inputMode="decimal"
						className="tabular-nums"
						value={value}
						aria-invalid={parsedValue == null}
						onChange={(e) => setValue(e.target.value)}
						onBlur={() => {
							if (parsedValue != null && parsedValue !== result.value)
								save({ resultId: result.id, value: parsedValue });
						}}
					/>
				</Field>
				<Field label={t("records.results.unit")} htmlFor={id("unit")}>
					<Input
						id={id("unit")}
						value={unit}
						onChange={(e) => setUnit(e.target.value)}
						onBlur={() => {
							if (unit.trim() !== (result.unit ?? ""))
								save({ resultId: result.id, unit: unit.trim() || null });
						}}
					/>
				</Field>
				<Field label={t("records.results.collected")} htmlFor={id("date")}>
					<Input
						id={id("date")}
						type="date"
						value={date}
						onChange={(e) => setDate(e.target.value)}
						onBlur={() => {
							if (date !== (result.collectedAt?.slice(0, 10) ?? ""))
								save({ resultId: result.id, collectedAt: date || null });
						}}
					/>
				</Field>
				<Field label={t("records.results.rangeLow")} htmlFor={id("low")}>
					<Input
						id={id("low")}
						inputMode="decimal"
						className="tabular-nums"
						placeholder="—"
						value={low}
						aria-invalid={parsedLow === undefined}
						onChange={(e) => setLow(e.target.value)}
						onBlur={() => {
							if (parsedLow !== undefined && parsedLow !== result.refLow)
								save({ resultId: result.id, refLow: parsedLow });
						}}
					/>
				</Field>
				<Field label={t("records.results.rangeHigh")} htmlFor={id("high")}>
					<Input
						id={id("high")}
						inputMode="decimal"
						className="tabular-nums"
						placeholder="—"
						value={high}
						aria-invalid={parsedHigh === undefined}
						onChange={(e) => setHigh(e.target.value)}
						onBlur={() => {
							if (parsedHigh !== undefined && parsedHigh !== result.refHigh)
								save({ resultId: result.id, refHigh: parsedHigh });
						}}
					/>
				</Field>
			</div>
			{suggested && naming && (
				<form
					className="flex flex-wrap items-end gap-2"
					onSubmit={(e) => {
						e.preventDefault();
						if (name.trim()) track(name.trim());
					}}
				>
					<div className="min-w-0 flex-1 basis-48">
						<Field label={t("records.results.trackName")} htmlFor={id("name")}>
							<Input
								id={id("name")}
								value={name}
								maxLength={100}
								autoFocus
								aria-invalid={!name.trim()}
								onChange={(e) => setName(e.target.value)}
							/>
						</Field>
					</div>
					<Button
						type="submit"
						size="sm"
						disabled={!name.trim() || update.isPending}
					>
						{t("records.results.track")}
					</Button>
					<Button
						type="button"
						size="sm"
						variant="ghost"
						onClick={() => {
							setNaming(false);
							setName(suggested);
						}}
					>
						{t("common.cancel")}
					</Button>
				</form>
			)}
			<div className="flex flex-wrap items-center gap-2">
				{suggested && !naming && (
					<>
						<Button
							size="sm"
							disabled={update.isPending}
							onClick={() => track(suggested)}
						>
							<LineChart />
							{t("records.results.trackAs", { name: suggested })}
						</Button>
						<Button size="sm" variant="ghost" onClick={() => setNaming(true)}>
							{t("records.results.otherName")}
						</Button>
					</>
				)}
				{result.status !== "accepted" && !suggested && (
					<Button
						size="sm"
						disabled={!canAccept || update.isPending}
						onClick={() => save({ resultId: result.id, status: "accepted" })}
					>
						<Check />
						{t("records.results.accept")}
					</Button>
				)}
				<Button
					size="sm"
					variant="outline"
					disabled={remove.isPending}
					onClick={() => remove.mutate(result.id)}
				>
					<X />
					{t("records.results.reject")}
				</Button>
				<span aria-live="polite" className="text-xs text-muted-foreground">
					{update.isError
						? t("records.couldntSave", { message: update.error.message })
						: remove.isError
							? t("records.results.couldntRemove", {
									message: remove.error.message,
								})
							: update.isPending
								? t("records.saving")
								: suggested
									? ""
									: !canAccept && result.status === "pending"
										? t("records.results.needs")
										: ""}
				</span>
			</div>
		</div>
	);
}

function ExtractedText({ text }: { text: string }) {
	const [copied, setCopied] = useState(false);
	return (
		<Collapsible className="flex flex-col gap-2">
			<div className="flex items-center justify-between gap-2">
				<CollapsibleTrigger
					render={
						<Button variant="ghost" className="group -ml-3">
							{t("records.document.extractedText")}
							<ChevronDown className="transition-transform group-data-[panel-open]:rotate-180 motion-reduce:transition-none" />
						</Button>
					}
				/>
				<Button
					variant="outline"
					size="sm"
					onClick={() =>
						navigator.clipboard.writeText(text).then(
							() => setCopied(true),
							() => setCopied(false),
						)
					}
				>
					<Copy />
					<span aria-live="polite">
						{copied ? t("records.document.copied") : t("records.document.copy")}
					</span>
				</Button>
			</div>
			<CollapsibleContent>
				<pre className="max-h-[50dvh] overflow-auto rounded-2xl bg-muted/60 p-4 font-mono text-xs whitespace-pre-wrap select-text">
					{text}
				</pre>
			</CollapsibleContent>
		</Collapsible>
	);
}

/** Has the model read it again: a quiet action, confirmed, since it costs a model call. */
function ReadAgain({ id }: { id: string }) {
	const [open, setOpen] = useState(false);
	const retry = useRetryDocument();
	return (
		<>
			<Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
				<RotateCw />
				{t("records.document.readAgain")}
			</Button>
			<AlertDialog
				open={open}
				onOpenChange={(next) => {
					setOpen(next);
					if (!next) retry.reset();
				}}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							{t("records.document.readAgainTitle")}
						</AlertDialogTitle>
						<AlertDialogDescription>
							{t("records.document.readAgainBody")}
						</AlertDialogDescription>
					</AlertDialogHeader>
					{retry.isError && (
						<p className="text-sm text-muted-foreground">
							{t("records.document.couldntStart", {
								message: retry.error.message,
							})}
						</p>
					)}
					<AlertDialogFooter>
						<AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
						<AlertDialogAction
							disabled={retry.isPending}
							onClick={() =>
								retry.mutate(id, { onSuccess: () => setOpen(false) })
							}
						>
							{t("records.document.readAgain")}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	);
}

function DeleteDocument({ id, title }: { id: string; title: string }) {
	const [open, setOpen] = useState(false);
	const remove = useDeleteDocument();
	const navigate = useNavigate();
	return (
		<>
			<Button
				variant="destructive"
				className="h-10 sm:h-8"
				onClick={() => setOpen(true)}
			>
				<Trash2 />
				{t("records.document.delete")}
			</Button>
			<AlertDialog open={open} onOpenChange={setOpen}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							{t("records.document.deleteTitle")}
						</AlertDialogTitle>
						<AlertDialogDescription>
							{t("records.document.deleteBody", { title })}
						</AlertDialogDescription>
					</AlertDialogHeader>
					{remove.isError && (
						<p className="text-sm text-muted-foreground">
							{t("records.document.couldntDelete", {
								message: remove.error.message,
							})}
						</p>
					)}
					<AlertDialogFooter>
						<AlertDialogCancel>{t("records.document.keep")}</AlertDialogCancel>
						<AlertDialogAction
							variant="destructive"
							disabled={remove.isPending}
							onClick={() =>
								remove.mutate(id, {
									onSuccess: () => navigate({ to: "/records" }),
								})
							}
						>
							{t("records.document.delete")}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	);
}
