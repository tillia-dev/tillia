import { Link } from "@tanstack/react-router";
import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import { useActivities } from "@/api/activities.query";
import { ScoreCardContent, scoreCardClass } from "@/components/score-card";
import {
	Carousel,
	CarouselContent,
	CarouselItem,
} from "@/components/ui/carousel";
import { t } from "@/i18n";
import type { Reading } from "@/lib/metrics";
import { type Score, weekScores } from "@/lib/scores";
import { cn } from "@/lib/utils";

const toneText = { heart: "text-heart", body: "text-primary" };
const toneStroke = { heart: "var(--heart)", body: "var(--primary)" };

/** Withings' top row: one card per area, swiped sideways. */
export function ScoreRow({ byEntity }: { byEntity: Map<string, Reading[]> }) {
	// Two weeks of training: more than enough at most a few sessions a day.
	const { activities } = useActivities(40);
	const scores = weekScores(byEntity, activities);
	return (
		<Carousel opts={{ align: "start", dragFree: true }}>
			<CarouselContent className="-ml-3">
				{scores.map((score) => (
					<CarouselItem
						key={score.key}
						className="basis-[38%] pl-3 sm:basis-1/5"
					>
						<ScoreCard score={score} />
					</CarouselItem>
				))}
			</CarouselContent>
		</Carousel>
	);
}

/** One area's card (components/score-card), linking to its page. */
function ScoreCard({ score }: { score: Score }) {
	const Arrow =
		score.trend === "up"
			? ArrowUpRight
			: score.trend === "down"
				? ArrowDownRight
				: ArrowRight;
	return (
		<Link
			{...score.link}
			className={cn(scoreCardClass, "transition-colors hover:bg-muted/40")}
			aria-label={
				score.value === null
					? t("home.scores.cardNoData", {
							title: score.title,
							ringMeans: score.ringMeans,
						})
					: t("home.scores.card", {
							title: score.title,
							value: score.value,
							unit: score.unit,
							ringMeans: score.ringMeans,
						})
			}
		>
			<ScoreCardContent
				icon={score.icon}
				title={score.title}
				value={score.value}
				unit={score.unit}
				ring={score.ring}
				color={toneStroke[score.tone]}
				toneClass={toneText[score.tone]}
				badge={score.trend && <Arrow className="size-3" strokeWidth={2.5} />}
			/>
		</Link>
	);
}
