import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, UserPlus } from "lucide-react";
import { type FormEvent, useState } from "react";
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
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { t } from "@/i18n";
import { formatDate } from "@/i18n/format";
import { fetchInLanguage } from "@/lib/hono";

type Members = {
	members: { id: string; email: string; name: string; owner: boolean }[];
	invites: { id: string; email: string; expiresAt: string }[];
};

async function call<T>(path: string, init?: RequestInit): Promise<T> {
	const res = await fetchInLanguage(path, {
		credentials: "same-origin",
		headers: { "Content-Type": "application/json" },
		...init,
	});
	const body = (await res.json().catch(() => null)) as T & { error?: string };
	if (!res.ok) throw new Error(body?.error ?? `${path}: ${res.status}`);
	return body;
}

const day = (iso: string) => formatDate(new Date(iso), "dayMonth");

/**
 * Local mode, the owner only: who is in, invite links (one person, one use,
 * a week), and removing someone with everything that is theirs.
 */
export function MembersCard() {
	const queryClient = useQueryClient();
	const list = useQuery({
		queryKey: ["members"],
		queryFn: () => call<Members>("/api/members"),
	});
	const refresh = () =>
		queryClient.invalidateQueries({ queryKey: ["members"] });
	const [link, setLink] = useState<string>();
	const [copied, setCopied] = useState(false);
	const [removing, setRemoving] = useState<Members["members"][number]>();

	const invite = useMutation({
		mutationFn: (email: string) =>
			call<{ url: string }>("/api/members/invites", {
				method: "POST",
				body: JSON.stringify({ email }),
			}),
		onSuccess: ({ url }) => {
			setLink(url);
			setCopied(false);
			void refresh();
		},
	});
	const withdraw = useMutation({
		mutationFn: (id: string) =>
			call<null>(`/api/members/invites/${id}`, { method: "DELETE" }),
		onSuccess: refresh,
	});
	const remove = useMutation({
		mutationFn: (id: string) =>
			call<null>(`/api/members/${id}`, { method: "DELETE" }),
		onSuccess: () => {
			setRemoving(undefined);
			void refresh();
		},
	});

	const submit = (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		const form = e.currentTarget;
		invite.mutate(String(new FormData(form).get("email")), {
			onSuccess: () => form.reset(),
		});
	};

	return (
		<Card className="max-sm:[--card-spacing:--spacing(4)]">
			<CardHeader>
				<CardTitle>{t("account.settings.members")}</CardTitle>
				<CardDescription>{t("account.members.description")}</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				<form onSubmit={submit} className="flex gap-2">
					<Input
						name="email"
						type="email"
						placeholder={t("account.members.theirEmail")}
						aria-label={t("account.members.emailToInvite")}
						required
					/>
					<Button type="submit" variant="outline" disabled={invite.isPending}>
						<UserPlus className="size-4" />
						{t("account.members.invite")}
					</Button>
				</form>
				{invite.isError && (
					<p className="text-sm text-destructive">{invite.error.message}</p>
				)}
				{link && (
					<div className="space-y-1">
						<div className="flex items-center gap-2">
							<code className="flex-1 truncate rounded-lg bg-muted px-3 py-2 font-mono text-sm">
								{link}
							</code>
							<Button
								variant="outline"
								onClick={async () => {
									await navigator.clipboard.writeText(link);
									setCopied(true);
								}}
							>
								{copied ? (
									<Check className="size-4" />
								) : (
									<Copy className="size-4" />
								)}
								{copied ? t("account.copied") : t("account.copy")}
							</Button>
						</div>
						<p className="text-xs text-muted-foreground">
							{t("account.members.linkNote")}
						</p>
					</div>
				)}

				<ul className="divide-y">
					{list.data
						? [
								...list.data.members.map((m) => (
									<li key={m.id} className="flex items-center gap-2 py-2">
										<div className="min-w-0 flex-1">
											<div className="truncate text-sm">{m.name}</div>
											<div className="truncate text-xs text-muted-foreground">
												{m.email}
											</div>
										</div>
										{m.owner ? (
											<span className="text-xs text-muted-foreground">
												{t("account.members.owner")}
											</span>
										) : (
											<Button
												data-slot="settings-quiet"
												variant="ghost"
												size="sm"
												onClick={() => setRemoving(m)}
											>
												{t("account.members.remove")}
											</Button>
										)}
									</li>
								)),
								...list.data.invites.map((i) => (
									<li key={i.id} className="flex items-center gap-2 py-2">
										<div className="min-w-0 flex-1">
											<div className="truncate text-sm">{i.email}</div>
											<div className="text-xs text-muted-foreground">
												{t("account.members.invited", {
													date: day(i.expiresAt),
												})}
											</div>
										</div>
										<Button
											data-slot="settings-quiet"
											variant="ghost"
											size="sm"
											disabled={withdraw.isPending}
											onClick={() => withdraw.mutate(i.id)}
										>
											{t("account.members.withdraw")}
										</Button>
									</li>
								)),
							]
						: [0, 1].map((n) => (
								<li key={n} className="py-2">
									<Skeleton className="h-9 w-56" />
								</li>
							))}
				</ul>

				<AlertDialog
					open={removing !== undefined}
					onOpenChange={(open) => {
						if (!open) {
							setRemoving(undefined);
							remove.reset();
						}
					}}
				>
					<AlertDialogContent>
						<AlertDialogHeader>
							<AlertDialogTitle>
								{t("account.members.removeTitle", {
									name: removing?.name ?? "",
								})}
							</AlertDialogTitle>
							<AlertDialogDescription>
								{t("account.members.removeBody", {
									email: removing?.email ?? "",
								})}
							</AlertDialogDescription>
						</AlertDialogHeader>
						{remove.isError && (
							<p className="text-sm text-muted-foreground">
								{t("account.members.removeFailed", {
									message: remove.error.message,
								})}
							</p>
						)}
						<AlertDialogFooter>
							<AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
							<AlertDialogAction
								disabled={remove.isPending}
								onClick={() => removing && remove.mutate(removing.id)}
							>
								{t("account.members.removeConfirm")}
							</AlertDialogAction>
						</AlertDialogFooter>
					</AlertDialogContent>
				</AlertDialog>
			</CardContent>
		</Card>
	);
}
