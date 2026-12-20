import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * A plain `<select>` styled like components/ui/input. The
 * browser's own picker: a wheel on a phone, and keyboard and screen reader
 * support without any of it written here.
 */
export function NativeSelect({
	className,
	children,
	...props
}: ComponentProps<"select">) {
	return (
		<div className={cn("relative", className)}>
			<select
				{...props}
				className="h-9 w-full appearance-none rounded-4xl border border-input bg-input/30 pr-8 pl-3 text-base outline-none transition-colors focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50 md:text-sm"
			>
				{children}
			</select>
			<ChevronDown
				aria-hidden
				className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
			/>
		</div>
	);
}
