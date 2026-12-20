import { QueryClient } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import ReactDOM from "react-dom/client";
import { sessionOptions } from "@/api/session.query";
import { onSignedOut } from "@/lib/hono";
import { routeTree } from "./routeTree.gen";

// Light or dark, following the system.
const dark = matchMedia("(prefers-color-scheme: dark)");
const applyTheme = () =>
	document.documentElement.classList.toggle("dark", dark.matches);
applyTheme();
dark.addEventListener("change", applyTheme);

const queryClient = new QueryClient();

// A 401 from /api: the session is gone, so the shell shows sign-in in place.
onSignedOut(() =>
	queryClient.setQueryData(sessionOptions.queryKey, { status: "signed-out" }),
);

const router = createRouter({
	context: {
		queryClient,
	},

	routeTree,
	defaultPreload: "intent",
	scrollRestoration: true,
});

declare module "@tanstack/react-router" {
	interface Register {
		router: typeof router;
	}
}

const rootElement = document.getElementById("app");
if (!rootElement) throw new Error("index.html has no #app");

if (!rootElement.innerHTML) {
	const root = ReactDOM.createRoot(rootElement);
	root.render(<RouterProvider router={router} />);
}
