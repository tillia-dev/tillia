import { ListFilter, X } from "lucide-react";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { t } from "@/i18n";
import {
	type DocumentFilter,
	FILTER_FIELDS,
	type FilterField,
} from "@/lib/documents";

const segment =
	"flex h-8 items-center px-3 text-sm outline-none transition-colors hover:bg-muted focus-visible:bg-muted";

/** "Filters": the attributes that can still be added as a chip. */
export function AddFilter({
	filters,
	onChange,
}: {
	filters: DocumentFilter[];
	onChange: (filters: DocumentFilter[]) => void;
}) {
	const free = (Object.keys(FILTER_FIELDS) as FilterField[]).filter(
		(field) => !filters.some((f) => f.field === field),
	);
	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				aria-label={t("records.filters.add")}
				className="inline-flex h-9 items-center gap-2 rounded-full border bg-card px-3 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
			>
				<ListFilter aria-hidden className="size-4" />
				{t("records.filters.button")}
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="min-w-48">
				{free.length === 0 ? (
					<DropdownMenuItem disabled>
						{t("records.filters.allAdded")}
					</DropdownMenuItem>
				) : (
					free.map((field) => (
						<DropdownMenuItem
							key={field}
							onClick={() =>
								onChange([...filters, { field, negated: false, value: null }])
							}
						>
							{FILTER_FIELDS[field].label}
						</DropdownMenuItem>
					))
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

/** One chip per filter: [Document type] [is] [Prescription] [x]. */
export function FilterChips({
	filters,
	onChange,
}: {
	filters: DocumentFilter[];
	onChange: (filters: DocumentFilter[]) => void;
}) {
	if (filters.length === 0) return null;
	const set = (field: FilterField, patch: Partial<DocumentFilter>) =>
		onChange(filters.map((f) => (f.field === field ? { ...f, ...patch } : f)));
	return (
		<ul
			className="flex flex-wrap gap-2"
			aria-label={t("records.filters.active")}
		>
			{filters.map((f) => {
				const { label, options } = FILTER_FIELDS[f.field];
				const chosen = options.find((o) => o.value === f.value);
				return (
					<li
						key={f.field}
						// A chip without its value yet is outlined, not solid.
						className={`flex items-center divide-x overflow-hidden rounded-full border bg-card ${f.value === null ? "border-dashed" : ""}`}
					>
						<span className={`${segment} hover:bg-transparent`}>{label}</span>
						<DropdownMenu>
							<DropdownMenuTrigger
								aria-label={t("records.filters.condition", { label })}
								className={`${segment} text-muted-foreground`}
							>
								{f.negated
									? t("records.filters.isNot")
									: t("records.filters.is")}
							</DropdownMenuTrigger>
							<DropdownMenuContent align="start" className="min-w-32">
								<DropdownMenuRadioGroup
									value={f.negated ? "not" : "is"}
									onValueChange={(v) => set(f.field, { negated: v === "not" })}
								>
									<DropdownMenuRadioItem value="is" closeOnClick>
										{t("records.filters.is")}
									</DropdownMenuRadioItem>
									<DropdownMenuRadioItem value="not" closeOnClick>
										{t("records.filters.isNot")}
									</DropdownMenuRadioItem>
								</DropdownMenuRadioGroup>
							</DropdownMenuContent>
						</DropdownMenu>
						<DropdownMenu>
							<DropdownMenuTrigger
								aria-label={t("records.filters.value", { label })}
								className={`${segment} font-medium`}
							>
								{chosen?.label ?? (
									<span className="font-normal text-muted-foreground">
										{t("records.filters.select")}
									</span>
								)}
							</DropdownMenuTrigger>
							<DropdownMenuContent align="start" className="min-w-44">
								<DropdownMenuRadioGroup
									value={f.value ?? ""}
									onValueChange={(v) => set(f.field, { value: v })}
								>
									{options.map((o) => (
										<DropdownMenuRadioItem
											key={o.value}
											value={o.value}
											closeOnClick
										>
											{o.label}
										</DropdownMenuRadioItem>
									))}
								</DropdownMenuRadioGroup>
							</DropdownMenuContent>
						</DropdownMenu>
						<button
							type="button"
							aria-label={t("records.filters.remove", { label })}
							className={`${segment} px-2 text-muted-foreground`}
							onClick={() =>
								onChange(filters.filter((x) => x.field !== f.field))
							}
						>
							<X aria-hidden className="size-4" />
						</button>
					</li>
				);
			})}
		</ul>
	);
}
