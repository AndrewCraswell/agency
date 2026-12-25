import { Input } from "@buildkitgg/shadcn/input"

type DateTimeProps = { label: string; value: string; onChange: (next: string) => void }

export function DateTimeFields({ label, value, onChange }: DateTimeProps) {
  const [day = "", time = ""] = value.split("T")

  return (
    <fieldset className="grid grid-cols-[1.4fr_1fr] gap-4 min-w-0" aria-label={label}>
      <Input
        type="date"
        className="h-10 shadow-none"
        value={day}
        aria-label={label + " date"}
        onChange={(e) => onChange(e.target.value + "T" + time)}
      />
      <Input
        type="time"
        className="h-10 shadow-none"
        value={time.slice(0, 5)}
        aria-label={label + " time"}
        onChange={(e) => onChange(day + "T" + e.target.value)}
      />
    </fieldset>
  )
}
