/** What a weigh-in is made of, on the stem's day, on the published ranges. */
import { useQuery } from "@tanstack/react-query";
import { meOptions } from "@/api/me.query";
import { t } from "@/i18n";
import { formatNumber, formatShort } from "@/i18n/format";
import {
	type Band,
	bandOf,
	bmi,
	bmiBands,
	compositionBands,
	visceralBands,
} from "@/lib/biomarkers";
import { useThread } from "./engine";
import { useSignals } from "./series";
import { dayMonth } from "./time";

type Row = {
	name: string;
	value: number;
	format: (v: number) => string;
	bands: Band[] | null;
};

const PARTS = [
	["fat", "fat_ratio_pct"],
	["lean", "fat_free_mass"],
	["muscle", "muscle_mass_pct"],
	["bone", "bone_mass_pct"],
] as const;

export function Composition() {
	const { day } = useThread();
	const got = useSignals([
		"weight",
		"height",
		"visceral_fat",
		"fat_ratio_pct",
		"fat_free_mass",
		"muscle_mass_pct",
		"bone_mass_pct",
	]);
	const { data: me } = useQuery(meOptions);
	const weighed = got.weight?.latest(day, 400);
	if (!weighed) return null;
	const height = got.height?.latest(day, 6000)?.value;
	const rows: Row[] = [];
	if (height)
		rows.push({
			name: t("design.composition.bmi"),
			value: bmi(weighed.value, height),
			format: (v) => formatNumber(v, 1),
			bands: bmiBands,
		});
	const visceral = got.visceral_fat?.at(weighed.day);
	if (visceral !== undefined)
		rows.push({
			name: t("design.composition.visceralFat"),
			value: visceral,
			format: (v) => formatNumber(v),
			bands: visceralBands,
		});
	const person = { sex: me?.sex ?? null, birthDate: me?.birthDate ?? null };
	for (const [kind, type] of PARTS) {
		const v = got[type]?.at(weighed.day);
		if (v === undefined) continue;
		rows.push({
			name: t(`design.composition.${kind}`),
			// Lean mass is stored in kilos; its range is a share of the weight.
			value: kind === "lean" ? (v / weighed.value) * 100 : v,
			format: (n) => t("home.percent", { value: formatNumber(n, 1) }),
			bands: compositionBands(kind, person, new Date(weighed.day * 864e5)),
		});
	}
	if (!rows.length) return null;
	return (
		<section className="b-list-page">
			<h2>{t("design.composition.title", { date: dayMonth(weighed.day) })}</h2>
			<ul className="b-rows">
				{rows.map((r) => (
					<li key={r.name} className="b-body-row">
						<span>{r.name}</span>
						<strong>{r.format(r.value)}</strong>
						{r.bands ? (
							<Scale bands={r.bands} value={r.value} />
						) : (
							<span className="b-quiet">
								{t("design.composition.setProfile")}
							</span>
						)}
						<span>{r.bands && bandOf(r.bands, r.value)?.label}</span>
					</li>
				))}
			</ul>
		</section>
	);
}

/** One true scale, with the middle band marked and its ends named. */
function Scale({ bands, value }: { bands: Band[]; value: number }) {
	const ends = bands.map((b) => b.to).filter(Number.isFinite);
	const a = Math.min(...ends);
	const b = Math.max(...ends);
	const room = b > a ? (b - a) * 0.8 : a * 0.6;
	const lo = Math.max(
		0,
		Math.min(ends.length > 1 ? a - room : 0, value - room / 4),
	);
	const hi = Math.max(b + room, value + room / 4);
	const x = (v: number) => ((v - lo) / (hi - lo)) * 100;
	const from = ends.length > 1 ? a : lo;
	return (
		<span className="b-scale" aria-hidden>
			<i style={{ left: `${x(from)}%`, width: `${x(b) - x(from)}%` }} />
			<b style={{ left: `${x(value)}%` }} />
			{ends.map((e) => (
				<small key={e} style={{ left: `${x(e)}%` }}>
					{formatShort(e, 2)}
				</small>
			))}
		</span>
	);
}
