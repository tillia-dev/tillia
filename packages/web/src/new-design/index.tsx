// The new design, for members who turned it on in Settings, Experimental
// (routes/_dash.tsx). The whole history is one strip of days with
// a single flower stem standing in it: the day under the stem is the day
// every page shows, and pulling the stem's leaf away opens a stretch of days,
// which is the only range picker in the app.
import "./new-design.css";
import "./settings.css";
import { useQuery } from "@tanstack/react-query";
import { Link, Outlet, useLocation } from "@tanstack/react-router";
import {
	Droplet,
	FileText,
	House,
	LayoutGrid,
	type LucideIcon,
	PersonRunning,
	TestTube,
} from "lucide-react";
import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";
import { markersOptions } from "@/api/labs.query";
import { sessionOptions } from "@/api/session.query";
import { initials } from "@/components/app-shell";
import { BrandMark } from "@/components/brand-mark";
import { ImportDrawer } from "@/components/import-drawer";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useIsMobile } from "@/hooks/use-mobile";
import { t } from "@/i18n";
import { CyclePage } from "./cycle";
import { useCycles } from "./cycle-data";
import { DataPage } from "./data";
import { Ruler } from "./dock";
import { forgetInks } from "./draw";
import { thread } from "./engine";
import { ExercisePage } from "./exercise";
import { HomePage } from "./home";
import { useMarks } from "./lanes";
import { MarkerPage } from "./marker";
import { MetricPage } from "./metric";
import { SleepPage } from "./night";
import { Entry } from "./page";
import { RecordsPage } from "./records";
import { useScrubKeys } from "./scrub";
import { totals, useActs, useIsFemale, useTypes } from "./series";
import { dayOf } from "./time";

export function NewDesign({
	path,
	unavailable = false,
}: {
	path: string;
	/** Tillia didn't answer (5xx, network). */
	unavailable?: boolean;
}) {
	const phone = useIsMobile();
	const app = useRef<HTMLDivElement>(null);
	const { types } = useTypes();
	const { acts } = useActs();
	const marks = useMarks();
	const cycles = useCycles();
	const { data: markers } = useQuery(markersOptions);
	useScrubKeys();

	// Its colours hang off the root, so what opens in a portal has them too.
	// Set before the first paint, and gone with it.
	useLayoutEffect(() => {
		const root = document.documentElement;
		root.dataset.design = "new";
		forgetInks();
		return () => {
			delete root.dataset.design;
			forgetInks();
		};
	}, []);

	// The strip's width and the stem's place, shared by every lane.
	useLayoutEffect(() => {
		const el = app.current;
		if (!el) return;
		const measure = () => {
			const w = el.clientWidth;
			const side = w < 768 ? 0 : w < 1100 ? 220 : w < 1700 ? 296 : 360;
			const place = w < 768 ? 0.64 : 0.8;
			el.style.setProperty("--b-side", `${side}px`);
			el.style.setProperty("--b-n", `${Math.round((w - side) * place)}px`);
			thread.size(w - side, place);
		};
		measure();
		const seen = new ResizeObserver(measure);
		seen.observe(el);
		return () => seen.disconnect();
	}, []);

	// The thread begins with the first thing ever measured.
	useEffect(() => {
		const starts = [
			...types.flatMap((t) => (t.first ? [dayOf(t.first)] : [])),
			...acts.slice(0, 1).map((a) => a.day),
			...marks.map((m) => m.day),
			...(cycles ? cycles.days.keys() : []),
			...(markers ?? []).flatMap((m) =>
				m.points.map((p) => dayOf(p.collectedAt)),
			),
		];
		// Not a spread into Math.min: years of logs are too many arguments.
		if (starts.length) thread.setFirst(starts.reduce((a, b) => Math.min(a, b)));
	}, [types, acts, marks, cycles, markers]);

	// An app left open overnight wakes up on the new day.
	useEffect(() => {
		const check = () => thread.rollOver();
		check();
		const timer = window.setInterval(check, 60_000);
		document.addEventListener("visibilitychange", check);
		return () => {
			window.clearInterval(timer);
			document.removeEventListener("visibilitychange", check);
		};
	}, []);

	useEffect(() => {
		const repaint = () => {
			forgetInks();
			thread.redraw();
		};
		repaint();
		const seen = new MutationObserver(repaint);
		seen.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ["class", "data-design"],
		});
		void document.fonts.ready.then(repaint);
		return () => seen.disconnect();
	}, []);

	return (
		<div ref={app} className="b-app">
			<Top path={path} phone={phone} />
			<main className="b-main" key={path.startsWith("/settings") ? "s" : path}>
				{unavailable && (
					<Sheet>
						<Alert variant="destructive">
							<AlertTitle>{t("account.unreachable")}</AlertTitle>
							<AlertDescription>{t("common.tryAgainSoon")}</AlertDescription>
						</Alert>
					</Sheet>
				)}
				<Page path={path} phone={phone} />
			</main>
			<footer className="b-dock">
				{phone ? (
					<Places path={path} icons />
				) : (
					<Ruler
						load={acts.length ? totals(acts, "load") : null}
						marks={marks}
					/>
				)}
			</footer>
		</div>
	);
}

function Page({ path, phone }: { path: string; phone: boolean }) {
	if (path === "/home" || path === "/") return <HomePage />;
	if (path === "/data") return <DataPage />;
	if (path === "/exercise") return <ExercisePage />;
	if (path === "/cycle") return <CyclePage />;
	if (path === "/records") return <RecordsPage />;
	if (path === "/metric/sleep") return <SleepPage />;
	const [, section, a, b] = path.split("/");
	if (section === "metric" && a) return <MetricPage metricKey={a} />;
	if (section === "records" && a === "marker" && b)
		return <MarkerPage markerKey={decodeURIComponent(b)} />;
	// Settings is a dialog on a wider screen, over a page of the app.
	if (section === "settings" && !phone)
		return (
			<>
				<HomePage />
				<Outlet />
			</>
		);
	return (
		<>
			{path === "/settings" && <Entry title={t("account.nav.settings")} />}
			<Sheet>
				<Outlet />
			</Sheet>
		</>
	);
}

/** A page of the app as it was, on this shell's paper. */
function Sheet({ children }: { children: ReactNode }) {
	return <div className="b-sheet">{children}</div>;
}

const PLACES: {
	href: string;
	label: string;
	short?: string;
	/** Over the word, on a phone. */
	icon: LucideIcon;
	search?: { tab: "blood" };
	on: (path: string, blood: boolean) => boolean;
	female?: boolean;
}[] = [
	{
		href: "/home",
		get label() {
			return t("account.nav.home");
		},
		icon: House,
		on: (p) => p === "/home" || p === "/",
	},
	{
		href: "/data",
		get label() {
			return t("account.allData");
		},
		get short() {
			return t("design.places.dataShort");
		},
		icon: LayoutGrid,
		on: (p) => /^\/(data|metric|area)/.test(p),
	},
	{
		href: "/exercise",
		get label() {
			return t("account.nav.exercise");
		},
		icon: PersonRunning,
		on: (p) => p.startsWith("/exercise"),
	},
	{
		href: "/cycle",
		get label() {
			return t("account.nav.cycle");
		},
		icon: Droplet,
		on: (p) => p === "/cycle",
		female: true,
	},
	{
		href: "/records",
		get label() {
			return t("design.places.blood");
		},
		get short() {
			return t("design.places.bloodShort");
		},
		icon: TestTube,
		search: { tab: "blood" },
		on: (p, blood) =>
			p.startsWith("/records/marker") || (p === "/records" && blood),
	},
	{
		href: "/records",
		get label() {
			return t("account.nav.records");
		},
		icon: FileText,
		on: (p, blood) =>
			p.startsWith("/records") && !p.startsWith("/records/marker") && !blood,
	},
];

/** Every place: under the thumb with an icon on a phone, else as words along
 *  the top. */
function Places({ path, icons = false }: { path: string; icons?: boolean }) {
	const female = useIsFemale();
	const blood = useLocation({
		select: (l) => (l.search as { tab?: string }).tab === "blood",
	});
	return (
		<nav aria-label={t("account.nav.main")} className="b-places">
			{PLACES.filter((p) => !p.female || female).map((p) => (
				<Link
					key={p.label}
					to={p.href as "/records"}
					search={p.search ?? {}}
					// Two places share /records, so the router can't tell which is open.
					activeOptions={{ exact: true, includeSearch: true }}
					data-here={p.on(path, blood) || undefined}
					aria-current={p.on(path, blood) ? "page" : undefined}
				>
					{icons && <p.icon aria-hidden strokeWidth={1.75} />}
					{p.short ? (
						<>
							<span className="b-place-long">{p.label}</span>
							<span className="b-place-short">{p.short}</span>
						</>
					) : (
						p.label
					)}
				</Link>
			))}
		</nav>
	);
}

function Top({ path, phone }: { path: string; phone: boolean }) {
	const female = useIsFemale();
	return (
		<header className="b-top">
			<Link
				to="/home"
				className="b-brand"
				aria-label={t("design.places.brand")}
			>
				<BrandMark className="size-7" />
				<span>Tillia</span>
			</Link>
			{!phone && <Places path={path} />}
			<div className="b-top-end">
				{female && <ImportDrawer />}
				<Account />
			</div>
		</header>
	);
}

/** Straight to Settings. Signing out is in there, so the desktop dialog in
 *  components/settings.tsx needs its own Sign out, as the phone's list has. */
function Account() {
	const { data: session } = useQuery(sessionOptions);
	const user = session?.status === "signed-in" ? session.user : undefined;
	return (
		<Link
			to="/settings"
			className="b-account"
			aria-label={
				user
					? t("design.places.account", { name: user.name })
					: t("account.nav.settings")
			}
		>
			{user ? initials(user.name, user.email) : ""}
		</Link>
	);
}
