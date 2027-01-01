import { Link } from "@tanstack/react-router";
import { differenceInCalendarDays, format, parseISO, subDays } from "date-fns";
import { Dumbbell, PersonStanding } from "lucide-react";
import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, XAxis } from "recharts";
import { Card } from "@/components/ui/card";
import {
	type ChartConfig,
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
} from "@/components/ui/chart";
import { calendar, t } from "@/i18n";
import { formatDate, formatNumber } from "@/i18n/format";
import { toneClass } from "@/lib/metrics";
import { Big, Line1, recent, stat, TileChart, Title, tile } from "./tile";
import type { HomeData } from "./use-home";

export function BodyTile({ d }: { d: HomeData }) {
	const w = stat(d, "body-composition");
	const points = useMemo(
		() => recent(d.byEntity.get("weight"), 30, d.today),
		[d.byEntity, d.today],
	);
	if (!w) return null;
	const pct = (entity: string) => d.byEntity.get(entity)?.at(-1)?.value;
	const muscle = pct("muscle_mass_pct");
	const fat = pct("fat_ratio_pct");
	return (
		<Link
			to="/metric/$metric"
			params={{ metric: "body-composition" }}
			className="block"
		>
			<Card className={tile}>
				<div className="flex flex-col gap-2 px-5 pt-4 pb-3">
					<Title icon={PersonStanding} tone={toneClass.body}>
						{t("home.body.title")}
					</Title>
					<Big value={w.display} unit="kg" />
					{(muscle != null || fat != null) && (
						<Line1>
							{[
								muscle != null &&
									t("home.body.muscle", { value: formatNumber(muscle, 1) }),
								fat != null &&
									t("home.body.fat", { value: formatNumber(fat, 1) }),
							]
								.filter(Boolean)
								.join(" · ")}
						</Line1>
					)}
					<TileChart
						points={points}
						label={t("home.body.weight")}
						color="var(--primary)"
						minSpan={3}
					/>
				</div>
			</Card>
		</Link>
	);
}

export function TrainingTile({ d }: { d: HomeData }) {
	const days = Array.from({ length: 7 }, (_, i) => subDays(d.today, 6 - i));
	const data = days.map((day) => ({
		label: formatDate(day, "weekdayDayMonth"),
		day: format(day, "EEEEE", { locale: calendar() }),
		minutes: Math.round(
			d.activities
				.filter(
					(a) =>
						differenceInCalendarDays(day, parseISO(a.startTimeLocal)) === 0,
				)
				.reduce((sum, a) => sum + (a.durationS ?? 0), 0) / 60,
		),
	}));
	const total = data.reduce((sum, x) => sum + x.minutes, 0);
	const sessions = d.activities.filter(
		(a) => differenceInCalendarDays(d.today, parseISO(a.startTimeLocal)) < 7,
	).length;
	const config = {
		minutes: { label: t("home.training.minutes"), color: "var(--chart-3)" },
	} satisfies ChartConfig;
	return (
		<Link to="/exercise" className="block">
			<Card className={tile}>
				<div className="flex flex-col gap-2 px-5 pt-4 pb-3">
					<Title icon={Dumbbell} tone={toneClass.body}>
						{t("home.training.title")}
					</Title>
					<Big value={formatNumber(total)} unit={t("home.scores.minutes")} />
					<Line1>{t("home.training.sessions", { n: sessions })}</Line1>
					<ChartContainer
						config={config}
						className="h-[100px] w-full sm:h-[120px]"
					>
						<BarChart data={data} margin={{ left: 0, right: 0, top: 4 }}>
							<CartesianGrid vertical={false} />
							<XAxis
								dataKey="day"
								tickLine={false}
								axisLine={false}
								tickMargin={6}
							/>
							<ChartTooltip
								cursor={false}
								content={
									<ChartTooltipContent
										labelFormatter={(_, p) => p[0]?.payload.label}
									/>
								}
							/>
							<Bar
								dataKey="minutes"
								fill="var(--color-minutes)"
								radius={4}
								isAnimationActive={false}
							/>
						</BarChart>
					</ChartContainer>
				</div>
			</Card>
		</Link>
	);
}
