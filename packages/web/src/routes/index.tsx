import { createFileRoute, redirect } from "@tanstack/react-router";

// The search goes along: an app launcher may open /?auto=1 (straight to the OIDC provider).
export const Route = createFileRoute("/")({
	beforeLoad: () => {
		throw redirect({ href: `/home${location.search}` });
	},
});
