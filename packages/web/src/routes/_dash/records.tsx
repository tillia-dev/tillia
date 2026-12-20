import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
	ChevronRight,
	Plus,
	RotateCw,
	Search,
	TriangleAlert,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
	type DocumentSummary,
	documentsOptions,
	useRetryDocument,
} from "@/api/documents.query";
import { instanceOptions } from "@/api/instance.query";
import {
	labsSummaryOptions,
	type Marker,
	markersOptions,
} from "@/api/labs.query";
import { AddFilter, FilterChips } from "@/components/document-filters";
import { DocumentUpload, KIND_ICONS } from "@/components/document-upload";
import { MarkerCard } from "@/components/marker-card";
import { ReadingNotSetUp } from "@/components/not-set-up";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Empty, EmptyDescription } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import {
	type DocumentFilter,
	dateLabel,
	KIND_LABELS,
	matchesFilters,
} from "@/lib/documents";
import { flagInfo } from "@/lib/labs";
import { cn } from "@/lib/utils";

// No switch on the page: Documents is the page; ?tab=blood still opens the
// blood tests view (nothing links to it now).
type Tab = "documents" | "blood";

export const Route = createFileRoute("/_dash/records")({
	validateSearch: (search: Record<string, unknown>): { tab?: Tab } => ({
		tab: search.tab === "blood" ? "blood" : undefined,
	}),
	component: RouteComponent,
});

function RouteComponent() {
	const { tab = "documents" } = Route.useSearch();
	const navigate = useNavigate({ from: Route.fullPath });
	const go = (to: Tab) =>
		navigate({
			search: { tab: to === "documents" ? undefined : to },
			replace: true,
		});
	return (
		<DocumentUpload>
			{(openPicker) => (
				<div className="flex flex-col gap-4">
					{tab === "documents" ? (
						<DocumentsTab openPicker={openPicker} />
					) : (
						<>
							<h1 className="font-display text-3xl font-semibold tracking-[-0.01em]">
								Blood tests
							</h1>
							<BloodTab onReview={() => go("documents")} />
						</>
					)}
				</div>
			)}
		</DocumentUpload>
	);
}

function DocumentsTab({ openPicker }: { openPicker: () => void }) {
	const [text, setText] = useState("");
	const [q, setQ] = useState("");
	const [filters, setFilters] = useState<DocumentFilter[]>([]);
	// Searched after a pause in typing, not on every key.
	useEffect(() => {
		const timer = setTimeout(() => setQ(text.trim()), 300);
		return () => clearTimeout(timer);
	}, [text]);
	const {
		data: found,
		isPending,
		isError,
		error,
	} = useQuery(documentsOptions({ q }));
	const data = useMemo(
		() => (found ?? []).filter((d) => matchesFilters(d, filters)),
		[found, filters],
	);
	const filtered = Boolean(q || filters.some((f) => f.value));
	const { data: instance } = useQuery(instanceOptions);
	const readingOff = instance?.documentAi === false;
	// Nothing uploaded and nothing to read it with: the setup notice is the
	// whole page. With documents, it sits above them.
	const setupOnly = readingOff && data?.length === 0 && !filtered;

	return (
		<>
			{/* Title left; search, Filters and Add document right. On a phone the
			    search and Filters take their own line under the title. */}
			<div className="flex flex-wrap items-center gap-x-2 gap-y-3">
				<h1 className="mr-auto font-display text-3xl font-semibold tracking-[-0.01em]">
					Documents
				</h1>
				<div className="order-last flex w-full items-center gap-2 sm:order-none sm:w-auto">
					<div className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
						<Search
							aria-hidden
							className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
						/>
						<Input
							type="search"
							aria-label="Search documents"
							placeholder="Search documents"
							className="pl-9"
							value={text}
							onChange={(e) => setText(e.target.value)}
						/>
					</div>
					<AddFilter filters={filters} onChange={setFilters} />
				</div>
				<Button onClick={openPicker}>
					<Plus />
					Add document
				</Button>
			</div>
			<FilterChips filters={filters} onChange={setFilters} />
			{readingOff && (
				<ReadingNotSetUp
					className={cn("rounded-3xl", setupOnly && "min-h-[60svh]")}
				/>
			)}

			{isPending ? (
				<Card className="gap-0 rounded-3xl p-2">
					{[0, 1, 2, 3].map((i) => (
						<div key={i} className="flex items-center gap-3 px-3 py-4">
							<Skeleton className="size-5 rounded-full" />
							<Skeleton className="h-5 flex-1" />
						</div>
					))}
				</Card>
			) : isError ? (
				<p className="text-sm text-muted-foreground">
					Couldn't load documents: {error.message}
				</p>
			) : setupOnly ? null : data.length === 0 ? (
				<Empty className="rounded-3xl border p-8">
					<EmptyDescription>
						{filtered
							? "No documents match."
							: "Documents keeps your lab reports, prescriptions and letters, reads them for you, and turns blood tests into values you can follow over time. Add your first one with Add document, top right."}
					</EmptyDescription>
				</Empty>
			) : (
				<Card className="gap-0 rounded-3xl p-2">
					{data.map((doc) => (
						<DocumentRow key={doc.id} doc={doc} />
					))}
				</Card>
			)}
		</>
	);
}

function DocumentRow({ doc }: { doc: DocumentSummary }) {
	const Icon = KIND_ICONS[doc.kind];
	return (
		<div className="flex items-center gap-3 rounded-2xl px-3 py-3 transition-colors hover:bg-muted/50">
			<Icon aria-hidden className="size-5 shrink-0 text-muted-foreground" />
			<Link
				to="/records/$documentId"
				params={{ documentId: doc.id }}
				className="flex min-w-0 flex-1 flex-col rounded-sm focus-visible:outline-2 focus-visible:outline-ring"
			>
				<span className="truncate font-medium">{doc.title}</span>
				<span className="text-xs text-muted-foreground tabular-nums">
					{KIND_LABELS[doc.kind]} ·{" "}
					{doc.documentDate ? dateLabel(doc.documentDate) : "No date"}
				</span>
			</Link>
			<DocumentStatus doc={doc} />
		</div>
	);
}

/** Quiet when done; says what is going on otherwise. */
function DocumentStatus({ doc }: { doc: DocumentSummary }) {
	const retry = useRetryDocument();
	const { data: instance } = useQuery(instanceOptions);
	// Nothing will read it: no spinner promising otherwise.
	if (doc.status === "uploaded" && instance?.documentAi === false)
		return (
			<span className="shrink-0 text-xs text-muted-foreground">Not read</span>
		);
	if (doc.status === "uploaded" || doc.status === "reading")
		return (
			<span
				aria-live="polite"
				className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground"
			>
				<Spinner className="size-3.5 motion-reduce:animate-none" />
				Reading…
			</span>
		);
	if (doc.status === "failed")
		return (
			<span className="flex max-w-[45%] shrink-0 items-center gap-2 text-xs text-muted-foreground">
				<span className="hidden truncate sm:inline" title={doc.error ?? ""}>
					{doc.error ?? "Couldn't read it"}
				</span>
				<Button
					variant="outline"
					size="sm"
					disabled={retry.isPending}
					onClick={() => retry.mutate(doc.id)}
				>
					<RotateCw />
					Retry
				</Button>
			</span>
		);
	if (doc.status === "needs-review" && doc.pendingCount > 0)
		return (
			<span className="shrink-0 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-800 tabular-nums dark:text-amber-300">
				{doc.pendingCount} to review
			</span>
		);
	return (
		<ChevronRight
			aria-hidden
			className="size-4 shrink-0 text-muted-foreground"
		/>
	);
}

function BloodTab({ onReview }: { onReview: () => void }) {
	const { data, isPending, isError, error } = useQuery(markersOptions);
	const { data: summary } = useQuery(labsSummaryOptions);

	const review = summary && summary.needsReview > 0 && (
		<Button variant="outline" size="sm" className="w-fit" onClick={onReview}>
			<TriangleAlert className="text-amber-600 dark:text-amber-400" />
			{summary.needsReview}{" "}
			{summary.needsReview === 1 ? "document" : "documents"} to review
		</Button>
	);

	if (isPending)
		return (
			<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
				{[0, 1, 2, 3].map((i) => (
					<Skeleton key={i} className="h-40 rounded-3xl" />
				))}
			</div>
		);
	if (isError)
		return (
			<p className="text-sm text-muted-foreground">
				Couldn't load blood tests: {error.message}
			</p>
		);
	if (data.length === 0)
		return (
			<div className="flex flex-col gap-4">
				{review}
				<Empty className="rounded-3xl border p-8">
					<EmptyDescription>
						Add a lab report in Documents — values appear here once reviewed.
					</EmptyDescription>
				</Empty>
			</div>
		);

	// Within range is only said of markers that have a range to be within.
	const verdict = (m: Marker) =>
		flagInfo(m.latest.flag, m.refLow, m.refHigh)?.direction ?? null;
	const groups = [
		{
			title: "Outside the lab's range",
			markers: data.filter((m) => {
				const v = verdict(m);
				return v === "low" || v === "high";
			}),
		},
		{
			title: "Within range",
			markers: data.filter((m) => verdict(m) === "normal"),
		},
		{
			title: "No lab range",
			markers: data.filter((m) => verdict(m) === null),
		},
	];

	return (
		<div className="flex flex-col gap-8">
			{review}
			{groups.map(
				(g) =>
					g.markers.length > 0 && (
						<section key={g.title} className="flex flex-col gap-3">
							<h2 className="text-xl font-semibold tracking-tight">
								{g.title}
							</h2>
							<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
								{g.markers.map((m) => (
									<MarkerCard key={m.key} marker={m} />
								))}
							</div>
						</section>
					),
			)}
		</div>
	);
}
