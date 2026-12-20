import * as React from "react";

const MOBILE_BREAKPOINT = 768;
const QUERY = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`;

function subscribe(onChange: () => void) {
	const mql = window.matchMedia(QUERY);
	mql.addEventListener("change", onChange);
	return () => mql.removeEventListener("change", onChange);
}

/**
 * Read from the first render (shadcn's own starts at false and corrects
 * itself in an effect): AppShell picks the phone or the sidebar layout with
 * it, and a phone must not paint the sidebar's first.
 */
export function useIsMobile() {
	return React.useSyncExternalStore(
		subscribe,
		() => window.matchMedia(QUERY).matches,
		() => false,
	);
}
