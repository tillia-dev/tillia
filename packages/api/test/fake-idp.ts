/**
 * An in-process OpenID Connect provider, plain standards and nothing more:
 * discovery, an RS256 JWKS, authorization codes bound to a PKCE challenge,
 * ID tokens with the nonce, client_secret_basic at the token endpoint. Who
 * it signs in is `fake.user`; `accessToken` signs a JWT access token
 * directly, as the provider would for an MCP gateway.
 */
import { exportJWK, generateKeyPair, SignJWT } from "jose";

export type FakeUser = { sub: string; email: string; name: string };

type Code = {
	clientId: string;
	redirectUri: string;
	challenge: string;
	nonce: string;
	user: FakeUser;
};

export async function fakeIdp(client: { id: string; secret: string }) {
	const { publicKey, privateKey } = await generateKeyPair("RS256");
	const jwk = {
		...(await exportJWK(publicKey)),
		kid: "rsa1",
		alg: "RS256",
		use: "sig",
	};
	const codes = new Map<string, Code>();
	const fake = {
		issuer: "",
		user: { sub: "u1", email: "ada@example.com", name: "Ada King" } as FakeUser,
		/** Every authorization request, as its query. */
		authorizeRequests: [] as URLSearchParams[],
	};

	const sign = (
		claims: Record<string, unknown>,
		sub: string,
		aud: string,
		typ: string,
	) =>
		new SignJWT(claims)
			.setProtectedHeader({ alg: "RS256", kid: "rsa1", typ })
			.setIssuer(fake.issuer)
			.setSubject(sub)
			.setAudience(aud)
			.setIssuedAt()
			.setExpirationTime("1h")
			.sign(privateKey);

	const s256 = (verifier: string) =>
		new Bun.CryptoHasher("sha256").update(verifier).digest("base64url");

	const server = Bun.serve({
		port: 0,
		routes: {
			"/.well-known/openid-configuration": () =>
				Response.json({
					issuer: fake.issuer,
					authorization_endpoint: `${fake.issuer}/authorize`,
					token_endpoint: `${fake.issuer}/token`,
					userinfo_endpoint: `${fake.issuer}/userinfo`,
					jwks_uri: `${fake.issuer}/jwks`,
					response_types_supported: ["code"],
					subject_types_supported: ["public"],
					id_token_signing_alg_values_supported: ["RS256"],
					token_endpoint_auth_methods_supported: ["client_secret_basic"],
					code_challenge_methods_supported: ["S256"],
				}),
			"/jwks": () => Response.json({ keys: [jwk] }),
			// The person is already signed in here: approve at once.
			"/authorize": (req) => {
				const q = new URL(req.url).searchParams;
				fake.authorizeRequests.push(q);
				const code = crypto.randomUUID();
				codes.set(code, {
					clientId: q.get("client_id") ?? "",
					redirectUri: q.get("redirect_uri") ?? "",
					challenge: q.get("code_challenge") ?? "",
					nonce: q.get("nonce") ?? "",
					user: fake.user,
				});
				const back = new URL(q.get("redirect_uri") ?? "");
				back.searchParams.set("code", code);
				back.searchParams.set("state", q.get("state") ?? "");
				return Response.redirect(back.href, 302);
			},
			"/token": {
				POST: async (req) => {
					const basic =
						req.headers.get("authorization")?.replace(/^Basic /, "") ?? "";
					const [id, secret] = Buffer.from(basic, "base64")
						.toString()
						.split(":");
					if (
						id !== client.id ||
						decodeURIComponent(secret ?? "") !== client.secret
					)
						return Response.json({ error: "invalid_client" }, { status: 401 });
					const form = new URLSearchParams(await req.text());
					const code = codes.get(form.get("code") ?? "");
					codes.delete(form.get("code") ?? "");
					if (
						!code ||
						code.clientId !== client.id ||
						code.redirectUri !== form.get("redirect_uri") ||
						code.challenge !== s256(form.get("code_verifier") ?? "")
					)
						return Response.json({ error: "invalid_grant" }, { status: 400 });
					const { sub, ...profile } = code.user;
					return Response.json({
						token_type: "Bearer",
						expires_in: 3600,
						access_token: crypto.randomUUID(),
						id_token: await sign(
							{ ...profile, nonce: code.nonce },
							sub,
							client.id,
							"JWT",
						),
					});
				},
			},
		},
	});
	fake.issuer = server.url.origin;
	return Object.assign(fake, {
		/** A JWT access token from this provider, for `aud`. */
		accessToken: ({ sub, ...profile }: FakeUser, aud: string) =>
			sign(profile, sub, aud, "at+jwt"),
		stop: () => server.stop(true),
	});
}
