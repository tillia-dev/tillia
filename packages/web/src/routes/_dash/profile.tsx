import { createFileRoute, redirect } from "@tanstack/react-router";

// Profile became Settings; old links and installed shortcuts land there.
export const Route = createFileRoute("/_dash/profile")({
	beforeLoad: () => {
		throw redirect({ to: "/settings", replace: true });
	},
});
