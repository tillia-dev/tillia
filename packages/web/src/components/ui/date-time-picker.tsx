import { cn } from "cn"
import { format, isValid, parse } from "date-fns"
import { CalendarIcon, ClockIcon } from "lucide-react"
import * as React from "react"
import { Button, buttonVariants } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { t } from "@/i18n"
import { formatDate } from "@/i18n/format"

/**
 * A date and a time to pick from, not a browser's native control: the shadcn
 * Calendar in a popover for the day, and two lists, hours and minutes, for the
 * time. Values are the strings the rest of the app already passes around,
 * "2026-10-26" and "05:52", so a native <input type="date"> or "time" swaps
 * for these one for one.
 */

const DAY = "yyyy-MM-dd"

const triggerClass = cn(
  buttonVariants({ variant: "outline" }),
  "w-full justify-start gap-2 bg-card font-normal data-[placeholder]:text-muted-foreground"
)

/** "Mon 26 Oct", and the year only when it isn't this one: it has to fit two to a row on a phone. */
const shortDay = (d: Date) =>
  formatDate(
    d,
    d.getFullYear() === new Date().getFullYear()
      ? "weekdayDayMonth"
      : "weekdayDayMonthYear"
  )

const parseDay = (value: string | undefined): Date | undefined => {
  if (!value) return undefined
  const d = parse(value, DAY, new Date())
  return isValid(d) ? d : undefined
}

function DatePicker({
  value,
  onChange,
  min,
  max,
  yearPicker = false,
  clearable = false,
  placeholder = t("account.ui.pickDate"),
  id,
  className,
  ...props
}: {
  /** "YYYY-MM-DD". */
  value: string | undefined
  onChange: (value: string | undefined) => void
  /** The earliest day that can be picked, "YYYY-MM-DD". */
  min?: string
  /** The latest day that can be picked, "YYYY-MM-DD". */
  max?: string
  /** Month and year dropdowns in the header, for a date far from today (a birthday). */
  yearPicker?: boolean
  /** Offer "Clear", for a date that may be left empty. */
  clearable?: boolean
  placeholder?: string
  id?: string
  className?: string
  "aria-label"?: string
}) {
  const [open, setOpen] = React.useState(false)
  const selected = parseDay(value)
  const earliest = parseDay(min)
  const latest = parseDay(max)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        id={id}
        data-slot="date-picker"
        data-placeholder={selected ? undefined : ""}
        className={cn(triggerClass, className)}
        {...props}
      >
        <CalendarIcon className="size-4 shrink-0 text-muted-foreground" />
        <span className="truncate">
          {selected ? shortDay(selected) : placeholder}
        </span>
      </PopoverTrigger>
      <PopoverContent className="w-auto gap-0 p-0" align="start">
        <Calendar
          mode="single"
          selected={selected}
          defaultMonth={selected ?? latest ?? earliest}
          {...(yearPicker && {
            captionLayout: "dropdown" as const,
            startMonth: earliest ?? new Date(1900, 0),
            endMonth: latest ?? new Date(),
          })}
          onSelect={(d) => {
            if (!d) return
            onChange(format(d, DAY))
            setOpen(false)
          }}
          disabled={[
            ...(earliest ? [{ before: earliest }] : []),
            ...(latest ? [{ after: latest }] : []),
          ]}
          weekStartsOn={1}
          showOutsideDays
        />
        <div className="flex items-center justify-between border-t px-3 py-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              onChange(format(new Date(), DAY))
              setOpen(false)
            }}
          >
            {t("common.today")}
          </Button>
          {clearable && selected && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                onChange(undefined)
                setOpen(false)
              }}
            >
              {t("account.ui.clear")}
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}

const pad = (n: number) => String(n).padStart(2, "0")
const HOURS = Array.from({ length: 24 }, (_, h) => h)

/** A column of choices with the chosen one scrolled into view when the popover opens. */
function Column({
  label,
  options,
  selected,
  onPick,
}: {
  label: string
  options: number[]
  selected: number | undefined
  onPick: (n: number) => void
}) {
  const chosen = React.useRef<HTMLButtonElement>(null)
  React.useEffect(() => {
    // Once the popover has been placed (it animates in, and until then the
    // list has no layout to scroll), and without animating the scroll itself.
    const t = setTimeout(
      () =>
        chosen.current?.scrollIntoView({ block: "center", behavior: "instant" }),
      120
    )
    return () => clearTimeout(t)
  }, [])
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{label}</legend>
      <ScrollArea className="h-56 w-16">
        <div className="flex flex-col gap-0.5 p-1">
          {options.map((n) => (
            <Button
              key={n}
              ref={n === selected ? chosen : undefined}
              type="button"
              size="sm"
              variant={n === selected ? "default" : "ghost"}
              aria-pressed={n === selected}
              className="w-full tabular-nums"
              onClick={() => onPick(n)}
            >
              {pad(n)}
            </Button>
          ))}
        </div>
      </ScrollArea>
    </fieldset>
  )
}

function TimePicker({
  value,
  onChange,
  minuteStep = 5,
  placeholder = "--:--",
  id,
  className,
  ...props
}: {
  /** "HH:mm". */
  value: string | undefined
  onChange: (value: string) => void
  /** The gap between the minutes offered; a minute already chosen is offered whatever it is. */
  minuteStep?: number
  placeholder?: string
  id?: string
  className?: string
  "aria-label"?: string
}) {
  const [open, setOpen] = React.useState(false)
  const m = /^(\d{1,2}):(\d{2})$/.exec(value ?? "")
  const hour = m ? Number(m[1]) : undefined
  const minute = m ? Number(m[2]) : undefined
  const minutes = React.useMemo(() => {
    const steps = Array.from(
      { length: Math.ceil(60 / minuteStep) },
      (_, i) => i * minuteStep
    )
    return minute !== undefined && !steps.includes(minute)
      ? [...steps, minute].sort((a, b) => a - b)
      : steps
  }, [minute, minuteStep])

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        id={id}
        data-slot="time-picker"
        data-placeholder={m ? undefined : ""}
        className={cn(triggerClass, className)}
        {...props}
      >
        <ClockIcon className="size-4 shrink-0 text-muted-foreground" />
        <span className="tabular-nums">
          {m ? `${pad(hour as number)}:${pad(minute as number)}` : placeholder}
        </span>
      </PopoverTrigger>
      <PopoverContent className="w-auto flex-row gap-1 p-1" align="start">
        <Column
          label={t("account.ui.hour")}
          options={HOURS}
          selected={hour}
          onPick={(h) => onChange(`${pad(h)}:${pad(minute ?? 0)}`)}
        />
        <Column
          label={t("account.ui.minute")}
          options={minutes}
          selected={minute}
          onPick={(mm) => {
            onChange(`${pad(hour ?? 0)}:${pad(mm)}`)
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}

/**
 * Both together, for one value: "2026-10-26T05:52", or undefined while nothing
 * is chosen. Picking a day with no time yet takes `defaultTime`; picking a
 * time with no day takes today.
 */
function DateTimePicker({
  value,
  onChange,
  label = t("account.ui.dateTime"),
  defaultTime = "09:00",
  clearable = false,
  className,
}: {
  value: string | undefined
  onChange: (value: string | undefined) => void
  /** Names the two buttons for screen readers: "<label> date", "<label> time". */
  label?: string
  defaultTime?: string
  clearable?: boolean
  className?: string
}) {
  const [date, time] = value?.split("T") ?? [undefined, undefined]
  return (
    <div className={cn("grid grid-cols-[1fr_auto] gap-2", className)}>
      <DatePicker
        aria-label={t("account.ui.dateOf", { label })}
        value={date}
        clearable={clearable}
        onChange={(d) => onChange(d ? `${d}T${time ?? defaultTime}` : undefined)}
      />
      <TimePicker
        aria-label={t("account.ui.timeOf", { label })}
        value={time}
        className="w-28"
        onChange={(t) => onChange(`${date ?? format(new Date(), DAY)}T${t}`)}
      />
    </div>
  )
}

export { DatePicker, DateTimePicker, TimePicker }
