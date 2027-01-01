import { useQueries, useQuery } from "@tanstack/react-query";
import { format, subDays, subYears } from "date-fns";
import {
	Bone,
	Dumbbell,
	Feather,
	Layers,
	type LucideIcon,
	Percent,
	PersonStanding,
} from "lucide-react";
import { useState } from "react";
import { meOptions } from "@/api/me.query";
import { trendsOptions } from "@/api/trends.query";
import { Stepper } from "@/components/stepper";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { t } from "@/i18n";
import { formatDate, formatNumber } from "@/i18n/format";
import {
	type Band,
	bandOf,
	bmi,
	bmiBands,
	compositionBands,
	visceralBands,
} from "@/lib/biomarkers";
import { type Reading, readings } from "@/lib/metrics";
import { cn } from "@/lib/utils";

const yearEntities = [
	"weight",
	"fat_ratio_pct",
	"muscle_mass_pct",
	"fat_free_mass",
	"bone_mass_pct",
	"visceral_fat",
] as const;
type Entity = (typeof yearEntities)[number];

const toneClass = {
	good: "bg-good",
	warn: "bg-warn",
	info: "bg-info",
} satisfies Record<Band["tone"], string>;

type Row = {
	icon: LucideIcon;
	name: string;
	value: string;
	/** Published bands, or the past year's spread when there are none. */
	bands: Band[] | null;
	raw: number;
	history: number[];
	/** Why there's no verdict, when that's not obvious. */
	note?: string;
};

/**
 * Withings' "All body biomarkers": one weigh-in at a time, each value against
 * a published range where one exists (lib/biomarkers.ts), otherwise against
 * where it has been over the past year, with no verdict.
 */
export function BodyBiomarkers() {
	const today = new Date();
	const end = format(today, "yyyy-MM-dd");
	const yearAgo = format(subDays(today, 365), "yyyy-MM-dd");
	const results = useQueries({
		queries: [
			...yearEntities.map((e) => trendsOptions(e, yearAgo, end)),
			// Measured once, years ago perhaps.
			trendsOptions("height", format(subYears(today, 15), "yyyy-MM-dd"), end),
		],
	});
	const { data: me } = useQuery(meOptions);
	const [picked, setPicked] = useState<number>();

	const series = Object.fromEntries(
		yearEntities.map((e, i) => [e, readings(results[i]?.data)]),
	) as Record<Entity, Reading[]>;
	const height = readings(results[yearEntities.length]?.data).at(-1)?.value;
	const weighIns = series.weight;
	const index = picked ?? weighIns.length - 1;
	const weighIn = weighIns[index];

	if (results.some((r) => r.isPending))
		return <Skeleton className="h-[420px] w-full rounded-3xl" />;
	if (!weighIn) return null;

	const on = (e: Entity, date = weighIn.date) =>
		series[e].find((r) => r.date.getTime() === date.getTime())?.value;
	// A share of body weight, for each weigh-in that has both.
	const share = (e: Entity) => (r: Reading) => {
		const part = on(e, r.date);
		return part === undefined ? [] : [(part / r.value) * 100];
	};

	const rows: Row[] = [];
	if (height) {
		rows.push({
			icon: PersonStanding,
			name: t("home.biomarkers.bmi"),
			value: formatNumber(bmi(weighIn.value, height), 1),
			raw: bmi(weighIn.value, height),
			bands: bmiBands,
			history: [],
		});
	}
	const visceral = on("visceral_fat");
	if (visceral !== undefined) {
		rows.push({
			icon: Layers,
			name: t("home.biomarkers.visceralFat"),
			value: formatNumber(visceral),
			raw: visceral,
			bands: visceralBands,
			history: [],
		});
	}
	// Withings' ranges for this person on the weigh-in's day; without sex and
	// birth date, each sits against its own past year instead.
	const person = { sex: me?.sex ?? null, birthDate: me?.birthDate ?? null };
	for (const [kind, e, name, icon, fromShare] of [
		["fat", "fat_ratio_pct", t("home.biomarkers.fat"), Percent, false],
		["lean", "fat_free_mass", t("home.biomarkers.lean"), Feather, true],
		["muscle", "muscle_mass_pct", t("home.biomarkers.muscle"), Dumbbell, false],
		["bone", "bone_mass_pct", t("home.biomarkers.bone"), Bone, false],
	] as const) {
		const v = on(e);
		if (v === undefined) continue;
		const raw = fromShare ? (v / weighIn.value) * 100 : v;
		const bands = compositionBands(kind, person, weighIn.date);
		rows.push({
			icon,
			name,
			value: t("home.percent", { value: formatNumber(raw, 1) }),
			raw,
			bands,
			history: fromShare
				? weighIns.flatMap(share(e))
				: series[e].map((r) => r.value),
			note: bands ? undefined : t("home.biomarkers.setProfile"),
		});
	}

	return (
		<section className="flex flex-col gap-4">
			<div className="flex items-center justify-between gap-2">
				<h3 className="title-section">{t("home.biomarkers.title")}</h3>
				<Stepper
					label={formatDate(weighIn.date, "dayMonthYear")}
					earlier={t("home.biomarkers.earlier")}
					later={t("home.biomarkers.later")}
					onEarlier={index > 0 ? () => setPicked(index - 1) : undefined}
					onLater={
						index < weighIns.length - 1 ? () => setPicked(index + 1) : undefined
					}
				/>
			</div>
			<Card className="gap-0 divide-y rounded-3xl py-0">
				{rows.map((row) => (
					<BiomarkerRow key={row.name} row={row} />
				))}
			</Card>
		</section>
	);
}

function BiomarkerRow({ row }: { row: Row }) {
	const Icon = row.icon;
	const band = row.bands ? bandOf(row.bands, row.raw) : undefined;
	return (
		<div className="flex items-center gap-4 px-5 py-4">
			<Icon className="size-5 shrink-0" />
			<div className="flex min-w-0 flex-1 flex-col">
				<span className="text-sm text-muted-foreground">{row.name}</span>
				<span
					className={cn(
						"font-semibold",
						!band && "text-sm font-normal text-muted-foreground",
					)}
				>
					{band?.label ?? row.note ?? t("home.biomarkers.pastYear")}
				</span>
			</div>
			<div className="flex w-32 shrink-0 flex-col gap-1">
				<span className="text-center font-semibold tabular-nums">
					{row.value}
				</span>
				{row.bands ? (
					<Bands bands={row.bands} value={row.raw} />
				) : (
					<Spread history={row.history} value={row.raw} />
				)}
			</div>
		</div>
	);
}

/** Equal segments, Withings-style: the one the value is in coloured, and a
 *  marker within it in proportion to where the value sits between its ends.
 *  Open-ended bands are drawn as wide as their neighbour. */
function Bands({ bands, value }: { bands: Band[]; value: number }) {
	const i = bands.findIndex((b) => value < b.to);
	const at = i === -1 ? bands.length - 1 : i;
	const lower = (k: number): number => {
		const before = bands[k - 1];
		if (before) return before.to;
		const next = bands[k + 1];
		const top = bands[k]?.to ?? 0;
		// The first band: as wide as the second, or down to zero.
		return next ? Math.max(0, top - (next.to - top)) : 0;
	};
	const upper = (k: number): number => {
		const top = bands[k]?.to ?? 0;
		if (Number.isFinite(top)) return top;
		const from = lower(k);
		return from + (from - lower(k - 1));
	};
	const lo = lower(at);
	const hi = upper(at);
	const within = Math.min(Math.max((value - lo) / (hi - lo || 1), 0.05), 0.95);
	const left = ((at + within) / bands.length) * 100;
	const active = bands[at];
	return (
		<div className="relative pt-2">
			<Marker left={left} />
			<div className="flex gap-1">
				{bands.map((b, k) => (
					<span
						key={b.label}
						className={cn(
							"h-3 flex-1 rounded-full",
							k === at && active ? toneClass[active.tone] : "bg-muted",
						)}
					/>
				))}
			</div>
		</div>
	);
}

/** No published range: where this value sits between the past year's lowest
 *  and highest. */
function Spread({ history, value }: { history: number[]; value: number }) {
	const min = Math.min(...history, value);
	const max = Math.max(...history, value);
	const left = ((value - min) / (max - min || 1)) * 100;
	return (
		<div className="relative pt-2">
			<Marker left={Math.min(Math.max(left, 3), 97)} />
			<div className="h-3 rounded-full bg-muted" />
		</div>
	);
}

function Marker({ left }: { left: number }) {
	return (
		<span
			className="absolute top-0 size-0 -translate-x-1/2 border-x-[6px] border-t-[7px] border-x-transparent border-t-foreground"
			style={{ left: `${left}%` }}
		/>
	);
}
