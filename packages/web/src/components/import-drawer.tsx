import { ChevronLeft, ChevronRight, Droplet, Import } from "lucide-react";
import { useState } from "react";
import { LogDay } from "@/components/cycle-log-drawer";
import { Button } from "@/components/ui/button";
import {
	Drawer,
	DrawerContent,
	DrawerDescription,
	DrawerHeader,
	DrawerTitle,
	DrawerTrigger,
} from "@/components/ui/drawer";
import { t } from "@/i18n";

/** Home's "Import": a sheet from below listing what can be added by hand,
 *  which turns into that thing's form in place. Cycle, for now. */
export function ImportDrawer() {
	const [open, setOpen] = useState(false);
	const [step, setStep] = useState<"menu" | "cycle">("menu");
	return (
		<Drawer
			open={open}
			onOpenChange={(o) => {
				setOpen(o);
				// Every opening starts from the list.
				if (!o) setStep("menu");
			}}
		>
			<DrawerTrigger render={<Button variant="outline" />}>
				<Import />
				{t("connect.drawer.import")}
			</DrawerTrigger>
			{/* Taller than a drawer's default: the cycle day fits a small phone. */}
			<DrawerContent className="data-[swipe-axis=y]:[--drawer-content-max-height:calc(100dvh-2.5rem)]">
				<DrawerHeader className="mx-auto w-full max-w-lg px-4 pt-6 pb-2 text-left group-data-[swipe-axis=y]/drawer-popup:text-left">
					{step === "menu" ? (
						<>
							<DrawerTitle>{t("connect.drawer.import")}</DrawerTitle>
							<DrawerDescription>
								{t("connect.drawer.question")}
							</DrawerDescription>
						</>
					) : (
						<div className="flex items-center gap-2">
							<Button
								variant="ghost"
								size="icon"
								aria-label={t("connect.drawer.back")}
								className="-ml-2"
								onClick={() => setStep("menu")}
							>
								<ChevronLeft className="size-5" />
							</Button>
							<DrawerTitle>{t("connect.drawer.logDay")}</DrawerTitle>
						</div>
					)}
				</DrawerHeader>
				<div className="mx-auto w-full max-w-lg overflow-y-auto px-4 pt-2 pb-8">
					{step === "menu" ? (
						<button
							type="button"
							onClick={() => setStep("cycle")}
							// A row the thumb can't miss: icon, what it is, where it goes.
							className="flex min-h-16 w-full items-center gap-3 rounded-2xl bg-muted/60 px-4 py-3 text-left transition-colors hover:bg-muted active:bg-muted"
						>
							<span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-heart/10 text-heart">
								<Droplet className="size-5" />
							</span>
							<span className="flex min-w-0 flex-1 flex-col">
								<span className="font-medium">{t("connect.drawer.cycle")}</span>
								<span className="text-sm text-muted-foreground">
									{t("connect.drawer.cycleAbout")}
								</span>
							</span>
							<ChevronRight className="size-5 text-muted-foreground" />
						</button>
					) : (
						// Mounted only on this step: it starts from today each time.
						<LogDay onDone={() => setOpen(false)} />
					)}
				</div>
			</DrawerContent>
		</Drawer>
	);
}
