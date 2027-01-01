import { useCanGoBack, useNavigate, useRouter } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";

// Music's back button: a frosted bubble. The steppers share it, a size down.
export const bubble =
	"inline-flex shrink-0 items-center justify-center rounded-full bg-background/50 text-foreground ring-1 ring-foreground/10 backdrop-blur transition-colors hover:bg-background/70 disabled:pointer-events-none disabled:opacity-30";

/** Back where the page was opened from, or Home when it was opened directly.
 *  `compact`: the chevron alone, beside a title on one row. */
export function BackButton({ compact = false }: { compact?: boolean }) {
	const router = useRouter();
	const canGoBack = useCanGoBack();
	const navigate = useNavigate();
	return (
		<button
			type="button"
			onClick={() =>
				canGoBack ? router.history.back() : navigate({ to: "/home" })
			}
			aria-label={compact ? t("common.back") : undefined}
			className={cn(
				bubble,
				compact
					? "size-10 sm:size-8"
					: "h-10 gap-1 pr-4 pl-2.5 text-sm font-medium sm:h-8",
			)}
		>
			<ChevronLeft className="size-5" strokeWidth={2.5} />
			{compact ? null : t("common.back")}
		</button>
	);
}
