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
import { docsUrl } from "@/lib/docs";
import { client } from "@/lib/hono";

export const Route = createFileRoute("/_dash/settings/access")({
	component: RouteComponent,
});

/** Copies `text`, and says so on the button for two seconds. */
function useCopied() {
	const [copied, setCopied] = useState(false);
	return {
		copied,
		copy: async (text: string) => {
			await navigator.clipboard.writeText(text);
			setCopied(true);
			setTimeout(() => setCopied(false), 2000);
		},
	};
}

function CopyButton({
	label,
	copied,
	onClick,
}: {
	label: string;
	copied: boolean;
	onClick: () => void;
}) {
	return (
		<Button
			variant="outline"
			onClick={onClick}
			className="shrink-0"
			aria-label={label}
		>
			{copied ? <Check className="size-4" /> : <Copy className="size-4" />}
			{copied ? "Copied" : "Copy"}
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
	const { copied, copy } = useCopied();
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
				label="API key"
				note={
					<>
						{key
							? "Shown only now: copy it before you leave this page. "
							: "Only you see a new key, once. "}
						For scripts that sync an integration or import a WHOOP export; it
						signs in nowhere else.{" "}
						<a
							href={`${docsUrl("sync")}#from-a-script`}
							target="_blank"
							rel="noreferrer"
							className="underline underline-offset-4 hover:text-foreground"
						>
							How to use it
						</a>
					</>
				}
			>
				<div className="flex items-center gap-2 px-4 py-2">
					<code className="flex-1 truncate font-mono text-sm">
						Bearer {key ?? "tillia_sk_••••••••••••••••"}
					</code>
					{key ? (
						<CopyButton
							label="Copy key"
							copied={copied}
							onClick={() => copy(`Bearer ${key}`)}
						/>
					) : (
						<Button
							variant="outline"
							className="shrink-0"
							onClick={() => setOpen(true)}
						>
							<RefreshCw className="size-4" />
							New key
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
						<AlertDialogTitle>Make a new key?</AlertDialogTitle>
						<AlertDialogDescription>
							Your current key stops working: whatever uses it needs the new
							one. The new key is shown once.
						</AlertDialogDescription>
					</AlertDialogHeader>
					{create.isError && (
						<p className="text-sm text-muted-foreground">
							Couldn't make one: {create.error.message}
						</p>
					)}
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							disabled={create.isPending}
							onClick={() => create.mutate()}
						>
							Make a new key
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	);
}

/**
 * This server's MCP address, to add to Claude or another client. The client
 * signs in through Tillia itself (OAuth), so nothing else is copied.
 */
function Mcp() {
	const { copied, copy } = useCopied();
	const url = `${window.location.origin}/mcp`;
	return (
		<Group
			label="MCP"
			note={
				<>
					Add it as a custom connector (in Claude: Settings → Connectors). You
					sign in and allow it; there's no key to paste.{" "}
					<a
						href={docsUrl("features/mcp")}
						target="_blank"
						rel="noreferrer"
						className="underline underline-offset-4 hover:text-foreground"
					>
						How to connect
					</a>
				</>
			}
		>
			<div className="flex items-center gap-2 px-4 py-2">
				<code className="flex-1 truncate font-mono text-sm">{url}</code>
				<CopyButton
					label="Copy MCP address"
					copied={copied}
					onClick={() => copy(url)}
				/>
			</div>
		</Group>
	);
}

function RouteComponent() {
	return (
		<SettingsPage title="Access">
			<Mcp />
			<ApiKey />
		</SettingsPage>
	);
}
