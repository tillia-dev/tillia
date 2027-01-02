import { useMutation } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Check, Copy, RefreshCw } from "lucide-react";
import { useState } from "react";
import { Group, SettingsPage } from "@/components/settings";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { docsUrl } from "@/lib/docs";
import { client } from "@/lib/hono";

export const Route = createFileRoute("/_dash/settings/access")({
	component: RouteComponent,
});

/**
 * Writes `text` to the clipboard. The Clipboard API can be refused (no
 * permission, an http:// address, some in-app browsers), so it falls back
 * to the older copy command on a hidden text area.
 */
async function writeClipboard(text: string): Promise<boolean> {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		const area = document.createElement("textarea");
		area.value = text;
		area.setAttribute("readonly", "");
		area.style.position = "fixed";
		area.style.opacity = "0";
		document.body.append(area);
		area.select();
		const ok = document.execCommand("copy");
		area.remove();
		return ok;
	}
}

type CopyState = "idle" | "copied" | "failed";

/** Copies `text`, and says how it went on the button for two seconds. */
function useCopied() {
	const [state, setState] = useState<CopyState>("idle");
	return {
		state,
		copy: async (text: string) => {
			setState((await writeClipboard(text)) ? "copied" : "failed");
			setTimeout(() => setState("idle"), 2000);
		},
	};
}

function CopyButton({
	label,
	state,
	onClick,
}: {
	label: string;
	state: CopyState;
	onClick: () => Promise<void>;
}) {
	return (
		<Button
			variant="outline"
			onClick={() => void onClick()}
			className="shrink-0"
			aria-label={label}
		>
			{state === "copied" ? (
				<Check className="size-4" />
			) : (
				<Copy className="size-4" />
			)}
			{state === "copied"
				? t("account.copied")
				: state === "failed"
					? t("account.couldntCopy")
					: t("account.copy")}
		</Button>
	);
}

/**
 * The personal key, for scripts and API clients (POST /api/cron/:vendor).
 * The server keeps only its hash, so a key is seen once: when it is made.
 * Making one (confirmed) replaces the one before, which stops working.
 */
function ApiKey() {
	const [key, setKey] = useState<string>();
	const [open, setOpen] = useState(false);
	const { state, copy } = useCopied();
	const create = useMutation({
		mutationFn: async () => {
			const res = await client.api.me["api-key"].$post();
			if (!res.ok) throw new Error(`/api/me/api-key: ${res.status}`);
			return (await res.json()).apiKey;
		},
		onSuccess: (apiKey) => {
			setKey(apiKey);
			setOpen(false);
		},
	});

	return (
		<>
			<Group
				label={t("account.access.apiKey")}
				docs={`${docsUrl("sync")}#from-a-script`}
				// Said only once there's a key to lose: it's never shown again.
				note={key ? t("account.access.apiKeyNote") : undefined}
			>
				<div className="flex items-center gap-2 px-4 py-2">
					<code className="flex-1 select-all truncate font-mono text-sm">
						{`Bearer ${key ?? "tillia_sk_••••••••••••••••"}`}
					</code>
					{key ? (
						<CopyButton
							label={t("account.access.copyKey")}
							state={state}
							onClick={() => copy(`Bearer ${key}`)}
						/>
					) : (
						<Button
							variant="outline"
							className="shrink-0"
							onClick={() => setOpen(true)}
						>
							<RefreshCw className="size-4" />
							{t("account.access.newKey")}
						</Button>
					)}
				</div>
			</Group>
			<AlertDialog
				open={open}
				onOpenChange={(next) => {
					setOpen(next);
					if (!next) create.reset();
				}}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							{t("account.access.confirmTitle")}
						</AlertDialogTitle>
						<AlertDialogDescription>
							{t("account.access.confirmBody")}
						</AlertDialogDescription>
					</AlertDialogHeader>
					{create.isError && (
						<p className="text-sm text-muted-foreground">
							{t("account.access.failed", { message: create.error.message })}
						</p>
					)}
					<AlertDialogFooter>
						<AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
						<AlertDialogAction
							disabled={create.isPending}
							onClick={() => create.mutate()}
						>
							{t("account.access.confirm")}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	);
}

/**
 * This server's MCP address, to add to Claude or another client as a
 * connector. The client signs in through Tillia itself (OAuth), so there's
 * no key to paste; the docs say how.
 */
function Mcp() {
	const { state, copy } = useCopied();
	const url = `${window.location.origin}/mcp`;
	return (
		<Group label="MCP" docs={docsUrl("features/mcp")}>
			<div className="flex items-center gap-2 px-4 py-2">
				<code className="flex-1 select-all truncate font-mono text-sm">
					{url}
				</code>
				<CopyButton
					label={t("account.access.copyMcp")}
					state={state}
					onClick={() => copy(url)}
				/>
			</div>
		</Group>
	);
}

function RouteComponent() {
	return (
		<SettingsPage title={t("account.settings.access")}>
			<Mcp />
			<ApiKey />
		</SettingsPage>
	);
}
