import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import tsconfigPaths from "vite-tsconfig-paths";

// The server behind the dev server: in development this page's origin is
// Vite's, and the server's paths are passed through so the session cookie
// and the OAuth redirects stay on it, as in production.
const api = process.env.TILLIA_API_URL ?? "http://localhost:3010";

const config = defineConfig(({ mode }) => ({
	server: {
		port: 4000,
		proxy: {
			"/api": api,
			"/auth": api,
			"/oauth": api,
			"/mcp": api,
			"/.well-known": api,
		},
	},
	plugins: [
		mode !== "production" && devtools(),
		tsconfigPaths({ projects: ["./tsconfig.json"] }),
		tailwindcss(),
		// autoCodeSplitting: true split route internals (e.g. Outlet/useRouter)
		// across multiple chunks in a way that only broke under real network
		// latency (never reproduced on localhost) - React's hook dispatcher
		// ended up null when a route chunk's copy of the router context
		// executed out of sync with the main bundle, throwing "Invalid hook
		// call" (#321) on nearly every page load/navigation in production.
		tanstackRouter({ target: "react", autoCodeSplitting: false }),
		viteReact(),
		{
			// Cloudflare's Rocket Loader rewrites <script type="module"> tags to
			// defer/reorder their execution, which breaks the ESM module graph
			// (React ends up with a null hook dispatcher). data-cfasync="false"
			// is Rocket Loader's documented opt-out for specific scripts.
			name: "cfasync-false-on-module-scripts",
			transformIndexHtml(html: string) {
				return html.replace(
					/<script type="module"/g,
					'<script type="module" data-cfasync="false"',
				);
			},
		},
		VitePWA({
			registerType: "autoUpdate",
			includeAssets: ["favicon.svg", "favicon-32.png", "apple-touch-icon.png"],
			manifest: {
				id: "/",
				name: "Tillia",
				short_name: "Tillia",
				description: "Health and training data",
				start_url: "/",
				scope: "/",
				display: "standalone",
				lang: "en",
				dir: "ltr",
				categories: ["health", "fitness", "lifestyle"],
				theme_color: "#fafafa",
				background_color: "#fafafa",
				icons: [
					{
						src: "/icon-192.png",
						sizes: "192x192",
						type: "image/png",
						purpose: "any",
					},
					{
						src: "/icon-512.png",
						sizes: "512x512",
						type: "image/png",
						purpose: "any",
					},
					{
						src: "/icon-512-maskable.png",
						sizes: "512x512",
						type: "image/png",
						purpose: "maskable",
					},
				],
				// Chrome shows these in its install dialog.
				screenshots: [
					{
						src: "/screenshots/dashboard-wide.webp",
						sizes: "1440x900",
						type: "image/webp",
						form_factor: "wide",
						label: "The dashboard",
					},
					{
						src: "/screenshots/dashboard-narrow.webp",
						sizes: "702x1519",
						type: "image/webp",
						form_factor: "narrow",
						label: "The dashboard on a phone",
					},
				],
			},
			workbox: {
				// The fonts too, so the app keeps its type offline.
				globPatterns: ["**/*.{js,css,html,woff2}"],
				// Only the built app is precached; these are the server's and
				// always go to the network, never to index.html.
				navigateFallbackDenylist: [
					/^\/api/,
					/^\/auth/,
					/^\/oauth/,
					/^\/mcp/,
					/^\/\.well-known/,
				],
			},
		}),
	].filter(Boolean),
}));

export default config;
