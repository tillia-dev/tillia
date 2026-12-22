/**
 * A Withings API for end-to-end tests: the OAuth token endpoint (code and
 * refresh alike; a POSTed form only, as secrets don't belong in a URL, each
 * request noted in `tokenRequests`, answering for `account.userid`) and
 * `measure?action=getmeas`, for an account that weighed
 * itself on the 1st, 10th and 20th of every month from FIRST_DATA to today.
 * Answers are paged, PAGE_SIZE groups at a time, with `more` and `offset` as
 * Withings sends them, so a client that ignores paging stores a third of
 * the data. Every getmeas request is appended to `requests`. While `fail`
 * returns a status, every request answers it instead, in the body of a 200
 * as Withings does.
 */
export const FIRST_DATA = "2024-01";
export const PAGE_SIZE = 2;
const DAYS = [1, 10, 20];

/** Unix seconds of every weighing, from FIRST_DATA up to now. */
export function weighings(now = new Date()) {
	const [y, m] = FIRST_DATA.split("-").map(Number) as [number, number];
	const dates: number[] = [];
	for (let month = new Date(y, m - 1, 1); month <= now; ) {
		for (const day of DAYS) {
			const at = new Date(month.getFullYear(), month.getMonth(), day, 12);
			if (at <= now) dates.push(Math.floor(at.getTime() / 1000));
		}
		month = new Date(month.getFullYear(), month.getMonth() + 1, 1);
	}
	return dates;
}

type Failing = { status: number; error?: string };

export function startWithingsFake({
	fail,
}: {
	fail?: () => Failing | undefined;
} = {}) {
	const requests: { start: number; end: number; offset: number | null }[] = [];
	const tokenRequests: { grant_type: string | null }[] = [];
	const account = { userid: 4242 };
	const groups = weighings();
	const server = Bun.serve({
		port: 0,
		async fetch(req) {
			const url = new URL(req.url);
			const failing = fail?.();
			if (failing) return Response.json({ ...failing, body: {} });
			if (url.pathname === "/v2/oauth2") {
				const type = req.headers.get("content-type") ?? "";
				const inUrl = ["client_secret", "refresh_token", "code"].some((name) =>
					url.searchParams.has(name),
				);
				if (
					req.method !== "POST" ||
					!type.startsWith("application/x-www-form-urlencoded") ||
					inUrl
				)
					return new Response("bad request", { status: 400 });
				const form = new URLSearchParams(await req.text());
				tokenRequests.push({ grant_type: form.get("grant_type") });
				return Response.json({
					status: 0,
					body: {
						userid: account.userid,
						access_token: "fake-access",
						refresh_token: "fake-refresh",
						scope: "user.metrics",
						expires_in: 10800,
					},
				});
			}
			if (url.pathname !== "/measure" || req.method !== "POST")
				return new Response("not found", { status: 404 });
			const start = Number(url.searchParams.get("startdate"));
			const end = Number(url.searchParams.get("enddate"));
			const offset = Number(url.searchParams.get("offset") ?? 0);
			requests.push({
				start,
				end,
				offset: url.searchParams.has("offset") ? offset : null,
			});
			const inRange = groups.filter((d) => d >= start && d <= end);
			const page = inRange.slice(offset, offset + PAGE_SIZE);
			const more = offset + page.length < inRange.length;
			return Response.json({
				status: 0,
				body: {
					updatetime: end,
					timezone: "UTC",
					...(more ? { more: 1, offset: offset + page.length } : { more: 0 }),
					measuregrps: page.map((date) => ({
						grpid: date,
						attrib: 0,
						date,
						created: date,
						modified: date,
						category: 1,
						model: null,
						comment: null,
						measures: [{ value: 71500, type: 1, unit: -3 }],
					})),
				},
			});
		},
	});
	return {
		server,
		requests,
		tokenRequests,
		account,
		url: `http://127.0.0.1:${server.port}`,
	};
}
