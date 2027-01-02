import { WifiOffIcon } from "lucide-react";
import { useSyncExternalStore } from "react";
import { t } from "@/i18n";

function subscribe(onChange: () => void) {
	window.addEventListener("online", onChange);
	window.addEventListener("offline", onChange);
	return () => {
		window.removeEventListener("online", onChange);
		window.removeEventListener("offline", onChange);
	};
}

/**
 * navigator.onLine from the first render: React Query's onlineManager starts
 * at "online" and only learns otherwise from an event, so an app opened
 * offline would never say so.
 */
export function useOnline() {
	return useSyncExternalStore(
		subscribe,
		() => navigator.onLine,
		() => true,
	);
}

/**
 * Offline, the installed app still opens (the service worker has the shell)
 * but no health data is kept on the device, so every page waits on the
 * network. This says why, instead of leaving skeletons that look broken.
 */
export function OfflineBanner({ online }: { online: boolean }) {
	if (online) return null;
	return (
		<div
			role="status"
			className="fixed inset-x-0 top-[calc(env(safe-area-inset-top)+0.5rem)] z-50 flex justify-center px-4"
		>
			<p className="flex items-center gap-2 rounded-full border bg-background/95 px-3 py-1.5 text-sm shadow-sm backdrop-blur">
				<WifiOffIcon aria-hidden className="size-4 text-muted-foreground" />
				{t("account.offline")}
			</p>
		</div>
	);
}
