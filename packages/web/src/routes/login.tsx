import { createFileRoute, redirect } from "@tanstack/react-router";

// Sign-in used to be its own page; old links (/login?auto=1) still point here.
export const Route = createFileRoute("/login")({
	beforeLoad: () => {
		throw redirect({ href: `/home${location.search}` });
	},
});
