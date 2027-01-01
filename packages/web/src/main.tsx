import { QueryClient } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import ReactDOM from "react-dom/client";
import { meOptions } from "@/api/me.query";
import { sessionOptions } from "@/api/session.query";
import { onLocaleChange, setLocale, startingLocale } from "@/i18n";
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

// What the server worded is in the old language: ask again. Not the profile,
// whose answer is what changed it.
onLocaleChange(
	() =>
		void queryClient.invalidateQueries({
			predicate: (q) => q.queryKey[0] !== meOptions.queryKey[0],
		}),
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
	// The language first, or the page would open in English and change.
	void setLocale(startingLocale()).then(() =>
		root.render(<RouterProvider router={router} />),
	);
}
