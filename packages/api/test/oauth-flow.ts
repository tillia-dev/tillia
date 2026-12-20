/**
 * What an MCP client does to get a token from tillia (the MCP authorization
 * spec): register itself, send the person to /oauth/authorize with a PKCE
 * challenge, have them allow it on /consent, and exchange the code. `send`
 * is a request to tillia (in-process or over HTTP); `cookie` the signed-in
 * person's session.
 */
type Send = (path: string, init?: RequestInit) => Response | Promise<Response>;

export const REDIRECT = "http://127.0.0.1:33418/callback";

export const s256 = (verifier: string) =>
	new Bun.CryptoHasher("sha256").update(verifier).digest("base64url");

export async function register(
	send: Send,
	metadata: Record<string, unknown> = {},
) {
	const res = await send("/oauth/register", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({
			client_name: "Test MCP client",
			redirect_uris: [REDIRECT],
			token_endpoint_auth_method: "none",
			...metadata,
		}),
	});
	return {
		status: res.status,
		body: (await res.json()) as Record<string, string>,
	};
}

export function authorizeQuery(
	clientId: string,
	verifier: string,
	extra: Record<string, string> = {},
) {
	return new URLSearchParams({
		response_type: "code",
		client_id: clientId,
		redirect_uri: REDIRECT,
		code_challenge: s256(verifier),
		code_challenge_method: "S256",
		state: "client-state",
		scope: "mcp",
		...extra,
	});
}

export const tokenRequest = (send: Send, form: Record<string, string>) =>
	send("/oauth/token", {
		method: "POST",
		headers: { "Content-Type": "application/x-www-form-urlencoded" },
		body: new URLSearchParams(form),
	});

/** The whole flow, checking each step; returns the token answer. */
export async function signInMcpClient(
	send: Send,
	origin: string,
	cookie: string,
) {
	const { body: client } = await register(send);
	const verifier = crypto.randomUUID() + crypto.randomUUID();
	const query = authorizeQuery(client.client_id ?? "", verifier, {
		resource: `${origin}/mcp`,
	});

	const authorize = await send(`/oauth/authorize?${query}`);
	if (authorize.status !== 302)
		throw new Error(`authorize: ${authorize.status}`);
	const consentPage = new URL(authorize.headers.get("location") ?? "", origin);
	if (consentPage.pathname !== "/consent")
		throw new Error(`authorize sent to ${consentPage}`);

	const info = await send(`/oauth/consent${consentPage.search}`, {
		headers: { cookie },
	});
	const described = (await info.json()) as { client: string };
	if (described.client !== "Test MCP client")
		throw new Error(`consent: ${JSON.stringify(described)}`);

	const decision = await send("/oauth/consent", {
		method: "POST",
		headers: { cookie, origin, "Content-Type": "application/json" },
		body: JSON.stringify({ query: consentPage.search.slice(1), allow: true }),
	});
	const back = new URL(
		((await decision.json()) as { redirect: string }).redirect,
	);
	if (
		back.searchParams.get("state") !== "client-state" ||
		back.searchParams.get("iss") !== origin
	)
		throw new Error(`redirect back: ${back}`);

	const token = await tokenRequest(send, {
		grant_type: "authorization_code",
		code: back.searchParams.get("code") ?? "",
		redirect_uri: REDIRECT,
		client_id: client.client_id ?? "",
		code_verifier: verifier,
		resource: `${origin}/mcp`,
	});
	if (token.status !== 200)
		throw new Error(`token: ${token.status} ${await token.text()}`);
	return {
		client,
		tokens: (await token.json()) as {
			access_token: string;
			refresh_token: string;
			expires_in: number;
			token_type: string;
		},
	};
}

/** One JSON-RPC call to /mcp with a bearer token: the result, or the status. */
export async function mcp(
	send: Send,
	token: string,
	method: string,
	params: unknown = {},
) {
	const res = await send("/mcp", {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Accept: "application/json, text/event-stream",
			Authorization: `Bearer ${token}`,
		},
		body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
	});
	if (res.status !== 200) return { status: res.status, result: undefined };
	const raw = await res.text();
	const data = raw.startsWith("{")
		? raw
		: (raw.match(/^data: (.*)$/m)?.[1] ?? "null");
	return {
		status: 200,
		result: (JSON.parse(data) as { result: Record<string, unknown> }).result,
	};
}
