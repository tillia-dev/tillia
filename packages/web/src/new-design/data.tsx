import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { markersOptions } from "@/api/labs.query";
import { tag as language, t } from "@/i18n";
import { dataAreas, rawMetric, referenceTypes } from "@/lib/metrics";
import { useCycles } from "./cycle-data";
import { useThread } from "./engine";
import { CycleLane } from "./lanes";
import { MarkerLane } from "./marker-lane";
import { Entry, usePage } from "./page";
import { useTypes } from "./series";
import { nameOf, neat, SignalLane } from "./signals";
import { Group, Strip } from "./strip";
import { monthYear } from "./time";

/** Everything stored, one lane each, all on one axis. */
export function DataPage() {
	usePage("data", { wide: 90, phone: 34 });
	const { types, isPending, isError } = useTypes();
	const { data: markers = [], isError: noBlood } = useQuery(markersOptions);
	const cycles = useCycles();
	const { first } = useThread();
	const [find, setFind] = useState("");
	const q = find.trim().toLowerCase();
	const fits = (name: string, area: string) =>
		!q || name.toLowerCase().includes(q) || area.toLowerCase().includes(q);

	const shown = types.filter((t) => !referenceTypes.has(t.type));
	const placed = new Set(dataAreas.flatMap((a) => a.types));
	const areas = [
		...dataAreas.map((a) => ({
			key: a.key,
			title: a.title,
			types: a.types.flatMap((k) => shown.find((t) => t.type === k) ?? []),
		})),
		{
			key: "other",
			title: t("metrics.areas.other"),
			types: shown.filter((t) => !placed.has(t.type)),
		},
	].map((a) => ({
		...a,
		types: a.types.filter((t) => fits(nameOf(rawMetric(t)), a.title)),
	}));
	const blood = markers.filter((m) => fits(m.name, t("design.places.blood")));
	const cycle =
		Boolean(cycles?.cycles.length) &&
		fits(t("design.data.cycle"), t("metrics.areas.body"));
	const count =
		areas.reduce((n, a) => n + a.types.length, 0) +
		blood.length +
		(cycle ? 1 : 0);
	const missing = dataAreas
		.filter((a) => !a.types.some((k) => shown.some((t) => t.type === k)))
		.map((a) => t(`design.data.areas.${a.key}`));

	return (
		<>
			<Entry
				title={t("account.allData")}
				margin={
					<label className="b-find">
						<span className="sr-only">{t("design.data.find")}</span>
						<input
							type="search"
							placeholder={t("design.data.find")}
							value={find}
							onChange={(e) => setFind(e.target.value)}
						/>
					</label>
				}
			>
				<p>
					{isPending || isError
						? "\u00a0"
						: t("design.data.count", {
								n: count,
								month: monthYear(first),
							})}{" "}
					{!isPending &&
						!isError &&
						missing.length > 0 &&
						t("design.data.missing", {
							areas: new Intl.ListFormat(language(), {
								type: "unit",
							}).format(missing),
						})}
				</p>
			</Entry>
			{(isError || noBlood) && (
				<p className="b-empty" role="alert">
					{t(isError ? "design.data.loadError" : "design.data.bloodError")}
				</p>
			)}
			<Strip label={t("design.data.strip")} className="b-dense b-fill">
				{areas.map(
					(a) =>
						(a.types.length > 0 || (a.key === "body" && cycle)) && [
							<Group key={a.key}>{a.title}</Group>,
							...a.types.map((t) => (
								<SignalLane
									key={t.type}
									type={t.type}
									metric={neat(rawMetric(t, types))}
									name={nameOf(rawMetric(t))}
									h={40}
									tall={50}
								/>
							)),
							a.key === "body" && cycle && cycles && (
								<CycleLane
									key="cycle"
									h={42}
									tall={50}
									view={cycles}
									to="/cycle"
								/>
							),
						],
				)}
				{blood.length > 0 && [
					<Group key="blood">{t("design.places.blood")}</Group>,
					...blood.map((m) => (
						<MarkerLane key={m.key} marker={m} h={40} tall={50} />
					)),
				]}
				{!isPending && !isError && !noBlood && count === 0 && (
					<p className="b-empty">
						{q ? t("design.data.noMatch", { find }) : t("design.data.empty")}
					</p>
				)}
			</Strip>
		</>
	);
}
