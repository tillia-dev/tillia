import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import {
	createInvite,
	listMembers,
	normalizeEmail,
	removeMember,
	withdrawInvite,
} from "../auth/local";
import { translatorOf } from "../i18n";
import { requireOwner } from "../lib/auth";

// Local mode's owner: who is in, invite links, removing someone. In OIDC
// mode nobody is the owner (the provider decides who comes in), so it's 403.
export default new Hono()
	.use(requireOwner)
	.get(
		"/",
		describeRoute({ tags: ["Members"], summary: "List members" }),
		async (c) => c.json(await listMembers()),
	)
	.post(
		"/invites",
		describeRoute({ tags: ["Members"], summary: "Invite someone" }),
		async (c) => {
			const body = (await c.req.json().catch(() => null)) as {
				email?: unknown;
			} | null;
			const email =
				typeof body?.email === "string" ? normalizeEmail(body.email) : "";
			if (!/^[^\s@]+@[^\s@]+$/.test(email))
				return c.json({ error: translatorOf(c)("members.email") }, 400);
			const invite = await createInvite(email);
			if ("taken" in invite)
				return c.json({ error: translatorOf(c)("auth.taken", { email }) }, 409);
			c.header("Cache-Control", "no-store");
			return c.json(invite, 201);
		},
	)
	.delete(
		"/invites/:id",
		describeRoute({ tags: ["Members"], summary: "Revoke an invite" }),
		async (c) =>
			(await withdrawInvite(c.req.param("id")))
				? c.body(null, 204)
				: c.json({ error: translatorOf(c)("members.noInvite") }, 404),
	)
	.delete(
		"/:id",
		describeRoute({ tags: ["Members"], summary: "Remove a member" }),
		async (c) => {
			if (c.req.param("id") === c.var.user.id)
				return c.json({ error: translatorOf(c)("members.notYourself") }, 400);
			return (await removeMember(c.req.param("id")))
				? c.body(null, 204)
				: c.json({ error: translatorOf(c)("members.noMember") }, 404);
		},
	);
