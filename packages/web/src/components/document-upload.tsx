import { Link } from "@tanstack/react-router";
import {
	Check,
	FileText,
	FlaskConical,
	type LucideIcon,
	Mail,
	Pill,
	ScanLine,
	Syringe,
	TriangleAlert,
	X,
} from "lucide-react";
import { type DragEvent, type ReactNode, useRef, useState } from "react";
import { uploadDocument, useInvalidateRecords } from "@/api/documents.query";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { t } from "@/i18n";
import { ACCEPTED_TYPES, type Kind, uploadProblem } from "@/lib/documents";
import { cn } from "@/lib/utils";

export const KIND_ICONS = {
	lab: FlaskConical,
	prescription: Pill,
	letter: Mail,
	vaccination: Syringe,
	imaging: ScanLine,
	other: FileText,
} satisfies Record<Kind, LucideIcon>;

type Pending = {
	key: string;
	name: string;
	state: "sending" | "added" | "refused";
	progress: number;
	message?: string;
	id?: string;
};

let nextKey = 0;

/**
 * "Add document": a real button for the file picker (on a phone it offers
 * the camera too), and the whole section as a drop zone on a desktop. Each
 * file shows how it is going; a refused one says why.
 */
export function DocumentUpload({
	children,
}: {
	/** The page; a function gets what opens the file picker (the page's own "Add document"). */
	children?: ReactNode | ((openPicker: () => void) => ReactNode);
}) {
	const input = useRef<HTMLInputElement>(null);
	const [uploads, setUploads] = useState<Pending[]>([]);
	const [dragging, setDragging] = useState(false);
	const invalidate = useInvalidateRecords();

	const update = (key: string, patch: Partial<Pending>) =>
		setUploads((all) =>
			all.map((u) => (u.key === key ? { ...u, ...patch } : u)),
		);

	async function add(files: File[]) {
		const started = files.map((file) => {
			const problem = uploadProblem(file);
			const upload: Pending = {
				key: String(nextKey++),
				name: file.name,
				state: problem ? "refused" : "sending",
				progress: 0,
				message: problem ?? undefined,
			};
			return { file, upload, problem };
		});
		setUploads((all) => [...started.map((s) => s.upload), ...all]);
		await Promise.all(
			started
				.filter((s) => !s.problem)
				.map(async ({ file, upload }) => {
					const outcome = await uploadDocument(file, (progress) =>
						update(upload.key, { progress }),
					);
					if (outcome.ok)
						update(upload.key, { state: "added", progress: 1, id: outcome.id });
					else
						update(upload.key, {
							state: "refused",
							message: outcome.duplicateOf
								? t("records.upload.duplicate")
								: outcome.error,
							id: outcome.duplicateOf,
						});
				}),
		);
		await invalidate();
	}

	// Counted, not flagged: dragging over a child fires leave on the parent.
	const depth = useRef(0);
	const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes("Files");
	const dropHandlers = {
		onDragEnter: (e: DragEvent) => {
			if (!hasFiles(e)) return;
			e.preventDefault();
			depth.current++;
			setDragging(true);
		},
		onDragOver: (e: DragEvent) => {
			if (hasFiles(e)) e.preventDefault();
		},
		onDragLeave: () => {
			depth.current = Math.max(0, depth.current - 1);
			if (depth.current === 0) setDragging(false);
		},
		onDrop: (e: DragEvent) => {
			if (!hasFiles(e)) return;
			e.preventDefault();
			depth.current = 0;
			setDragging(false);
			void add([...e.dataTransfer.files]);
		},
	};

	return (
		<section
			aria-label={t("records.upload.section")}
			className={cn(
				"relative flex flex-col gap-4 rounded-3xl",
				dragging && "outline-2 outline-offset-4 outline-primary outline-dashed",
			)}
			{...dropHandlers}
		>
			{dragging && (
				<p
					role="status"
					className="rounded-2xl border border-dashed bg-card px-4 py-3 text-center text-sm font-medium"
				>
					{t("records.upload.drop")}
				</p>
			)}
			<input
				ref={input}
				type="file"
				className="sr-only"
				tabIndex={-1}
				aria-hidden
				accept={ACCEPTED_TYPES.join(",")}
				multiple
				onChange={(e) => {
					const files = [...(e.target.files ?? [])];
					e.target.value = "";
					if (files.length) void add(files);
				}}
			/>

			{/* Floating, so a file being sent (or refused) never moves the page. An
			    added file shows nothing here: it is in the list, reading. */}
			{uploads.some((u) => u.state !== "added") && (
				<ul
					aria-live="polite"
					className="fixed right-4 bottom-20 left-4 z-50 flex flex-col gap-2 sm:right-6 sm:bottom-6 sm:left-auto sm:w-96"
				>
					{uploads
						.filter((u) => u.state !== "added")
						.map((u) => (
							<UploadRow
								key={u.key}
								upload={u}
								onDismiss={() =>
									setUploads((all) => all.filter((x) => x.key !== u.key))
								}
							/>
						))}
				</ul>
			)}

			{typeof children === "function"
				? children(() => input.current?.click())
				: children}
		</section>
	);
}

function UploadRow({
	upload,
	onDismiss,
}: {
	upload: Pending;
	onDismiss: () => void;
}) {
	return (
		<li className="flex items-center gap-3 rounded-2xl bg-card px-4 py-2 text-sm shadow-lg ring-1 ring-foreground/10">
			{upload.state === "sending" ? (
				<Spinner className="size-4 shrink-0 motion-reduce:animate-none" />
			) : upload.state === "added" ? (
				<Check aria-hidden className="size-4 shrink-0" />
			) : (
				<TriangleAlert aria-hidden className="size-4 shrink-0 text-warn" />
			)}
			<div className="flex min-w-0 flex-1 flex-col gap-1">
				<span className="truncate font-medium">{upload.name}</span>
				{upload.state === "sending" ? (
					<progress
						className="h-1 w-full overflow-hidden rounded-full accent-primary"
						value={upload.progress}
						max={1}
						aria-label={t("records.upload.uploading", { name: upload.name })}
					/>
				) : (
					<span className="text-xs text-muted-foreground">
						{upload.state === "added"
							? t("records.upload.added")
							: upload.message}
						{upload.id && (
							<>
								{" · "}
								<Link
									to="/records/$documentId"
									params={{ documentId: upload.id }}
									className="font-medium text-primary underline-offset-4 hover:underline"
								>
									{t("records.open")}
								</Link>
							</>
						)}
					</span>
				)}
			</div>
			{upload.state !== "sending" && (
				<Button
					variant="ghost"
					size="sm"
					aria-label={t("records.upload.dismissNamed", { name: upload.name })}
					onClick={onDismiss}
				>
					<X />
					{t("records.upload.dismiss")}
				</Button>
			)}
		</li>
	);
}
