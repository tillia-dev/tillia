import { Link } from "@tanstack/react-router";
import { parseISO } from "date-fns";
import { ChevronRight } from "lucide-react";
import { KIND_ICONS } from "@/components/document-upload";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";
import { dateLabel } from "@/lib/documents";
import { dayLabel } from "@/lib/home";
import { homeEvents } from "./events";
import { listRow } from "./tile";
import type { HomeData } from "./use-home";

// ---- the island -----------------------------------------------------------

export function DocumentsCard({ d }: { d: HomeData }) {
	const docs = [...d.documents]
		.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
		.slice(0, 3);
	return (
		<Card className="gap-0 rounded-3xl p-2">
			<div className="flex items-center justify-between gap-3 px-3 py-3">
				<h3 className="font-medium">{t("home.documents.title")}</h3>
				<Link
					to="/records"
					className="flex items-center gap-1 text-sm text-muted-foreground"
				>
					{t("home.documents.all")}
					<ChevronRight className="size-4 text-foreground" />
				</Link>
			</div>
			{docs.length === 0 && (
				<p className="px-3 py-3 text-sm text-muted-foreground">
					{t("home.documents.empty")}
				</p>
			)}
			{docs.map((doc) => {
				const Icon = KIND_ICONS[doc.kind];
				return (
					<Link
						key={doc.id}
						to="/records/$documentId"
						params={{ documentId: doc.id }}
						className={listRow}
					>
						<Icon
							aria-hidden
							className="size-5 shrink-0 text-muted-foreground"
						/>
						<span className="flex min-w-0 flex-1 flex-col">
							<span className="truncate font-medium">{doc.title}</span>
							<span className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
								<span className="truncate">
									{doc.documentDate
										? dateLabel(doc.documentDate)
										: t("records.noDate")}
								</span>
								{doc.status === "needs-review" && doc.pendingCount > 0 && (
									<span className="shrink-0 rounded-full bg-warn-tint px-2 py-0.5 text-xs font-medium text-warn-ink">
										{t("home.documents.toReview", { n: doc.pendingCount })}
									</span>
								)}
							</span>
						</span>
						<ChevronRight
							aria-hidden
							className="size-4 shrink-0 text-muted-foreground"
						/>
					</Link>
				);
			})}
		</Card>
	);
}

export function TimelineCard({ d }: { d: HomeData }) {
	// Newest first, within a day too.
	const events = homeEvents(d, 7)
		.sort((a, b) => b.at - a.at)
		.slice(0, 10);
	const days = [...new Set(events.map((e) => e.day))];
	return (
		<Card className="gap-0 rounded-3xl p-2">
			<h3 className="px-3 py-3 font-medium">{t("home.timeline.title")}</h3>
			{days.map((day) => (
				<div key={day} className="flex flex-col">
					<span className="px-3 pt-2 pb-1 text-xs font-medium text-muted-foreground">
						{dayLabel(parseISO(day))}
					</span>
					{events
						.filter((e) => e.day === day)
						.map((e) => {
							const Icon = e.icon;
							return (
								<div key={e.id}>
									{e.to(
										<>
											<Icon
												aria-hidden
												className="size-4 shrink-0 text-muted-foreground"
											/>
											<span className="flex min-w-0 flex-1 flex-col">
												<span className="truncate text-sm font-medium">
													{e.title}
												</span>
												{e.detail && (
													<span className="truncate text-xs text-muted-foreground tabular-nums">
														{e.detail}
													</span>
												)}
											</span>
										</>,
										listRow,
									)}
								</div>
							);
						})}
				</div>
			))}
		</Card>
	);
}
