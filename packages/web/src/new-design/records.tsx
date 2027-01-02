import { useQuery } from "@tanstack/react-query";
import { Link, useSearch } from "@tanstack/react-router";
import { ArrowUpRight, Plus, RotateCw } from "lucide-react";
import {
	type DragEvent,
	type ReactNode,
	useEffect,
	useMemo,
	useState,
} from "react";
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
import { DocumentUpload } from "@/components/document-upload";
import { BloodTestPrompt } from "@/components/home/blood-test-prompt";
import { useHomeData } from "@/components/home/use-home";
import { Button } from "@/components/ui/button";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import { Spinner } from "@/components/ui/spinner";
import { t } from "@/i18n";
import { bloodAreas } from "@/lib/blood-areas";
import { docsUrl } from "@/lib/docs";
import {
	type DocumentFilter,
	KIND_LABELS,
	matchesFilters,
} from "@/lib/documents";
import { flagInfo } from "@/lib/labs";
import { thread, useThread } from "./engine";
import { type Mark, MarksLane } from "./lanes";
import { dotsOf, MarkerLane, standing } from "./marker-lane";
import { Entry, usePage } from "./page";
import { Group, Strip } from "./strip";
import { dateLong, dateOf, dayOf, monthShort, yearOf } from "./time";

export function RecordsPage() {
	const { tab } = useSearch({ from: "/_dash/records" });
	return tab === "blood" ? <Blood key="blood" /> : <Papers key="papers" />;
}

/* Blood tests */

const isLab = (m: Mark) => m.kind === "lab";

/** Outside a range the lab printed: a bare "H" has none to be outside of. */
const isOut = (m: Marker) => {
	const side = flagInfo(m.latest.flag, m.refLow, m.refHigh)?.direction;
	return side === "low" || side === "high";
};

function Blood() {
	usePage("blood", { wide: 560, phone: 540 });
	const { data = [], isPending, isError, error } = useQuery(markersOptions);
	const { data: summary } = useQuery(labsSummaryOptions);
	const home = useHomeData();
	const groups = useMemo(() => {
		const rest = data.filter((m) => !isOut(m));
		const areas = bloodAreas(rest, new Date(thread.today * 864e5));
		const placed = new Set(
			areas.flatMap((a) => [...a.markers, ...a.stale].map((m) => m.key)),
		);
		const row = (marker: Marker, area?: string) => ({ marker, area });
		return [
			{
				title: t("lanes.blood.outside"),
				rows: data.filter(isOut).map((m) => row(m)),
			},
			{
				title: t("lanes.blood.rest"),
				rows: [
					...areas.flatMap((a) =>
						[...a.markers, ...a.stale].map((m, i) =>
							row(m, i === 0 ? a.title : undefined),
						),
					),
					...rest.filter((m) => !placed.has(m.key)).map((m) => row(m)),
				],
			},
		].filter((g) => g.rows.length > 0);
	}, [data]);

	return (
		<>
			<Entry
				title={t("lanes.blood.title")}
				margin={
					<>
						{summary && summary.needsReview > 0 && (
							<Link to="/records" className="b-margin-note">
								<strong>
									{t("lanes.blood.toCheck", { n: summary.needsReview })}
									<ArrowUpRight aria-hidden />
								</strong>
								{t("lanes.blood.toCheckHint")}
							</Link>
						)}
						<BloodTestPrompt d={home} />
					</>
				}
			>
				{data.length > 0 ? (
					<Standing markers={data} />
				) : (
					<p>
						{isPending
							? "\u00a0"
							: isError
								? t("lanes.blood.loadError", { error: error.message })
								: t.rich("lanes.blood.empty", {
										documents: (chunks) => <Link to="/records">{chunks}</Link>,
									})}
					</p>
				)}
			</Entry>
			{data.length > 0 && (
				<Strip
					averaged={false}
					label={t("lanes.blood.overTime")}
					className="b-dense b-fill"
				>
					<MarksLane
						h={38}
						tall={52}
						name={t("lanes.blood.tests")}
						only={isLab}
					/>
					{groups.map((g) => [
						<Group key={g.title}>{g.title}</Group>,
						...g.rows.map(({ marker, area }) => (
							<MarkerLane
								key={marker.key}
								marker={marker}
								area={area}
								h={44}
								tall={52}
							/>
						)),
					])}
				</Strip>
			)}
		</>
	);
}

/** The results that stood on the day under the stem, counted. */
function Standing({ markers }: { markers: Marker[] }) {
	const { day } = useThread();
	const now = markers.flatMap((m) => {
		const d = standing(dotsOf(m), day).now;
		return d ? [d] : [];
	});
	const last = Math.max(...now.map((d) => d.day));
	const count = (f: string) => now.filter((d) => d.flag === f).length;
	if (now.length === 0)
		return <p>{t("lanes.blood.nothingBy", { date: dateLong(day) })}</p>;
	return (
		<p>
			{t("lanes.blood.standing", {
				n: now.length,
				date: dateLong(last),
				within: count("normal"),
				low: count("low"),
				high: count("high"),
			})}
		</p>
	);
}

/* Documents */

function Papers() {
	usePage("papers", { wide: 600, phone: 420 });
	const [text, setText] = useState("");
	const [q, setQ] = useState("");
	const [filters, setFilters] = useState<DocumentFilter[]>([]);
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
	const { data: instance } = useQuery(instanceOptions);
	const docs = useMemo(
		() => (found ?? []).filter((d) => matchesFilters(d, filters)),
		[found, filters],
	);
	const filtered = Boolean(q || filters.some((f) => f.value));
	// Nothing to read them with: no adding, by button or by drop.
	const off = instance?.documentAi === false;
	const Frame = off ? NoUpload : DocumentUpload;

	return (
		<Frame>
			{(openPicker) => (
				<>
					<Entry
						title={t("lanes.documents.title")}
						className="b-entry-papers"
						margin={
							<div className="b-add">
								{off ? (
									<NeedsAi />
								) : (
									<>
										<Button onClick={openPicker}>
											<Plus />
											{t("lanes.documents.add")}
										</Button>
										<p className="b-not-phone">
											{t("lanes.documents.addHint")}
										</p>
									</>
								)}
							</div>
						}
					/>
					<section className="b-list-page">
						<div className="b-tools">
							<input
								type="search"
								aria-label={t("lanes.documents.search")}
								placeholder={t("lanes.documents.search")}
								value={text}
								onChange={(e) => setText(e.target.value)}
							/>
							<AddFilter filters={filters} onChange={setFilters} />
							<FilterChips filters={filters} onChange={setFilters} />
						</div>
						{isError ? (
							<p className="b-empty">
								{t("lanes.documents.loadError", { error: error.message })}
							</p>
						) : (
							!isPending &&
							docs.length === 0 && (
								<p className="b-empty">
									{filtered
										? t("lanes.documents.noMatch")
										: off
											? t("lanes.documents.emptyNoAi")
											: t("lanes.documents.empty")}
								</p>
							)
						)}
						<ul className="b-papers">
							{docs.map((d) => (
								<PaperRow key={d.id} doc={d} />
							))}
						</ul>
					</section>
				</>
			)}
		</Frame>
	);
}

/** Documents without the upload: a dropped file does nothing, instead of the
 *  browser leaving the page to open it. */
function NoUpload({
	children,
}: {
	children: (openPicker: () => void) => ReactNode;
}) {
	const ignore = (e: DragEvent) => e.preventDefault();
	return (
		<section
			aria-label={t("lanes.documents.title")}
			onDragOver={ignore}
			onDrop={ignore}
		>
			{children(() => {})}
		</section>
	);
}

/** Add document, greyed out. Still focusable and tappable, so everyone can
 *  find out why. */
function NeedsAi() {
	return (
		<Popover>
			<PopoverTrigger
				openOnHover
				delay={80}
				render={<Button aria-disabled className="b-off" />}
			>
				<Plus />
				{t("lanes.documents.add")}
			</PopoverTrigger>
			<PopoverContent align="start" sideOffset={8} className="w-auto gap-1">
				<strong>{t("lanes.documents.needsAi")}</strong>
				<a
					className="b-link"
					href={docsUrl("features/documents")}
					target="_blank"
					rel="noreferrer"
				>
					{t("lanes.documents.needsAiHelp")}
				</a>
			</PopoverContent>
		</Popover>
	);
}

function PaperRow({ doc }: { doc: DocumentSummary }) {
	const { day } = useThread();
	const at = doc.documentDate ? dayOf(doc.documentDate) : null;
	return (
		<li
			className="b-paper"
			data-on={at === day || undefined}
			onPointerEnter={(e) => {
				if (e.pointerType === "mouse" && at !== null) thread.setHover(at);
			}}
			onPointerLeave={() => thread.setHover(null)}
		>
			<span className="b-paper-date">
				{at === null ? (
					<small>{t("records.noDate")}</small>
				) : (
					<>
						<b>{dateOf(at)}</b>
						<small>
							{monthShort(at)} {yearOf(at)}
						</small>
					</>
				)}
			</span>
			<Link
				to="/records/$documentId"
				params={{ documentId: doc.id }}
				className="b-paper-name"
			>
				{doc.title}
				<small>
					{doc.resultCount > 0
						? t("lanes.documents.kindResults", {
								kind: KIND_LABELS[doc.kind],
								n: doc.resultCount,
							})
						: KIND_LABELS[doc.kind]}
				</small>
			</Link>
			<Status doc={doc} />
		</li>
	);
}

function Status({ doc }: { doc: DocumentSummary }) {
	const retry = useRetryDocument();
	const { data: instance } = useQuery(instanceOptions);
	if (doc.status === "uploaded" && instance?.documentAi === false)
		return <span className="b-quiet">{t("lanes.documents.notRead")}</span>;
	if (doc.status === "uploaded" || doc.status === "reading")
		return (
			<span
				aria-live="polite"
				className="b-quiet inline-flex items-center gap-2"
			>
				<Spinner className="size-3.5 motion-reduce:animate-none" />
				{t("lanes.documents.reading")}
			</span>
		);
	if (doc.status === "failed")
		return (
			<span className="b-quiet inline-flex items-center gap-2">
				<span className="b-not-phone">
					{doc.error ?? t("lanes.documents.failed")}
				</span>
				<Button
					variant="outline"
					size="sm"
					disabled={retry.isPending}
					onClick={() => retry.mutate(doc.id)}
				>
					<RotateCw />
					{t("lanes.documents.retry")}
				</Button>
			</span>
		);
	if (doc.status === "needs-review" && doc.pendingCount > 0)
		return (
			<span className="b-check">
				{t("lanes.documents.toCheck", { n: doc.pendingCount })}
			</span>
		);
	return null;
}
