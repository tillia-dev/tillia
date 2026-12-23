import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { markersOptions } from "@/api/labs.query";
import { dataAreas, rawMetric, referenceTypes } from "@/lib/metrics";
import { useCycles } from "./cycle-data";
import { useThread } from "./engine";
import { CycleLane } from "./lanes";
import { MarkerLane } from "./marker-lane";
import { Entry, usePage } from "./page";
import { useTypes } from "./series";
import { nameOf, neat, SignalLane } from "./signals";
import { Group, Strip } from "./strip";
import { monthLong, yearOf } from "./time";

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
			title: a.title,
			types: a.types.flatMap((k) => shown.find((t) => t.type === k) ?? []),
		})),
		{ title: "Other", types: shown.filter((t) => !placed.has(t.type)) },
	].map((a) => ({
		title: a.title,
		types: a.types.filter((t) => fits(nameOf(rawMetric(t)), a.title)),
	}));
	const blood = markers.filter((m) => fits(m.name, "Blood tests"));
	const cycle = Boolean(cycles?.cycles.length) && fits("Cycle", "Body");
	const count =
		areas.reduce((n, a) => n + a.types.length, 0) +
		blood.length +
		(cycle ? 1 : 0);
	const missing = dataAreas
		.filter((a) => !a.types.some((k) => shown.some((t) => t.type === k)))
		.map((a) => a.title.toLowerCase());

	return (
		<>
			<Entry
				title="All data"
				margin={
					<label className="b-find">
						<span className="sr-only">Find a signal</span>
						<input
							type="search"
							placeholder="Find a signal"
							value={find}
							onChange={(e) => setFind(e.target.value)}
						/>
					</label>
				}
			>
				<p>
					{isPending || isError
						? "\u00a0"
						: `${count} ${count === 1 ? "signal" : "signals"} on one axis, from ${monthLong(first)} ${yearOf(first)} to today.${
								missing.length ? ` Nothing yet for ${missing.join(", ")}.` : ""
							}`}
				</p>
			</Entry>
			{(isError || noBlood) && (
				<p className="b-empty" role="alert">
					Couldn't load {isError ? "your data" : "blood markers"}; try again.
				</p>
			)}
			<Strip label="Every signal" className="b-dense b-fill">
				{areas.map(
					(a) =>
						(a.types.length > 0 || (a.title === "Body" && cycle)) && [
							<Group key={a.title}>{a.title}</Group>,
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
							a.title === "Body" && cycle && cycles && (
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
					<Group key="blood">Blood tests</Group>,
					...blood.map((m) => (
						<MarkerLane key={m.key} marker={m} h={40} tall={50} />
					)),
				]}
				{!isPending && !isError && !noBlood && count === 0 && (
					<p className="b-empty">
						{q ? `Nothing called “${find}”.` : "Nothing measured yet."}
					</p>
				)}
			</Strip>
		</>
	);
}
