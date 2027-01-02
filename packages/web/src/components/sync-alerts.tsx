import { useQuery } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { useState } from "react";
import {
	notificationsOptions,
	useRemoveTopic,
	useSaveTopic,
	useSendTest,
} from "@/api/notifications.query";
import { useAppForm } from "@/components/form";
import { NotSetUp } from "@/components/not-set-up";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { t } from "@/i18n";

// The server's rule for a topic (routes/notifications.ts).
const TOPIC = /^[-_A-Za-z0-9]{1,64}$/;

/**
 * Being told when a sync stops, through ntfy. The topic is a secret: it is
 * sent to the server and never shown again.
 */
export function SyncAlerts() {
	const { data, isError } = useQuery(notificationsOptions);

	return (
		<section data-slot="settings-group" className="space-y-2">
			<h2
				data-slot="settings-label"
				className="px-1 text-sm text-muted-foreground"
			>
				{t("connect.alerts.title")}
			</h2>
			<p className="px-1 text-sm text-muted-foreground">
				{t("connect.alerts.about")}
			</p>
			{data ? (
				data.server ? (
					<Topic server={data.server} topicSet={data.topicSet} />
				) : (
					<NotSetUp
						icon={Bell}
						title={t("connect.alerts.notSetUpTitle")}
						action={t("connect.alerts.notSetUpAction")}
						page="notifications"
						className="bg-card"
					>
						{t("connect.alerts.notSetUpAbout")}
					</NotSetUp>
				)
			) : isError ? (
				<p className="px-1 text-sm text-muted-foreground">
					{t("connect.alerts.loadFailed")}
				</p>
			) : (
				<Skeleton className="h-24 rounded-xl" />
			)}
		</section>
	);
}

function Topic({ server, topicSet }: { server: string; topicSet: boolean }) {
	const [changing, setChanging] = useState(false);
	const save = useSaveTopic();
	const remove = useRemoveTopic();
	const test = useSendTest();
	const form = useAppForm({
		defaultValues: { topic: "" },
		validators: {
			onChange: ({ value }) =>
				TOPIC.test(value.topic.trim())
					? undefined
					: {
							fields: {
								topic: t("connect.alerts.topicRule"),
							},
						},
		},
		onSubmit: async ({ value, formApi }) => {
			try {
				await save.mutateAsync(value.topic.trim());
			} catch {
				// Shown below from save.error.
				return;
			}
			formApi.reset();
			test.reset();
			setChanging(false);
		},
	});
	const error = save.error ?? remove.error;

	return (
		<div
			data-slot="settings-panel"
			className="space-y-3 rounded-xl bg-card p-4 text-sm ring-1 ring-foreground/10"
		>
			<p>
				{t.rich("connect.alerts.subscribe", {
					server,
					b: (chunks) => (
						<span className="font-medium break-all">{chunks}</span>
					),
				})}
			</p>
			{topicSet && !changing ? (
				<>
					<p className="font-medium">{t("connect.alerts.topicSaved")}</p>
					<div className="flex flex-wrap gap-2">
						<Button
							size="sm"
							disabled={test.isPending}
							onClick={() => test.mutate()}
						>
							{t("connect.alerts.sendTest")}
						</Button>
						<Button
							size="sm"
							variant="outline"
							onClick={() => {
								test.reset();
								save.reset();
								remove.reset();
								setChanging(true);
							}}
						>
							{t("connect.alerts.changeTopic")}
						</Button>
						<Button
							data-slot="settings-quiet"
							size="sm"
							variant="ghost"
							className="text-destructive"
							disabled={remove.isPending}
							onClick={() => {
								test.reset();
								remove.mutate();
							}}
						>
							{t("connect.alerts.remove")}
						</Button>
					</div>
					{test.isSuccess && <p role="status">{t("connect.alerts.sent")}</p>}
					{test.error && (
						<p role="alert" className="text-destructive">
							{test.error.message}
						</p>
					)}
				</>
			) : (
				<form
					noValidate
					onSubmit={(e) => {
						e.preventDefault();
						void form.handleSubmit();
					}}
				>
					<form.AppField name="topic">
						{(field) => (
							<field.TextField
								label={t("connect.alerts.topic")}
								hint={t("connect.alerts.topicHint")}
								autoComplete="off"
								autoCapitalize="none"
								autoCorrect="off"
								spellCheck={false}
							/>
						)}
					</form.AppField>
					<div className="mt-2 flex gap-2">
						<form.AppForm>
							<form.SubmitButton pendingLabel={t("connect.alerts.saving")}>
								{t("common.save")}
							</form.SubmitButton>
						</form.AppForm>
						{changing && (
							<Button
								type="button"
								variant="ghost"
								onClick={() => {
									form.reset();
									setChanging(false);
								}}
							>
								{t("common.cancel")}
							</Button>
						)}
					</div>
				</form>
			)}
			{error && (
				<p role="alert" className="text-destructive">
					{error.message}
				</p>
			)}
		</div>
	);
}
