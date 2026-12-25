import { NativeSelect, NativeSelectOption } from "@buildkitgg/shadcn/native-select"
import { Calendar } from "lucide-react"
import { dateRange } from "./performance"

type PeriodPickerProps = {
  label: string
  value: string
  options: string[]
  onChange: (value: string) => void
}

export function PeriodPicker({ label, value, options, onChange }: PeriodPickerProps) {
  return (
    <div className="relative">
      <NativeSelect
        aria-label={label}
        className="w-full [&_select]:h-10 [&_svg]:hidden"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((option) => (
          <NativeSelectOption key={option} value={option}>
            {dateRange(option)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <Calendar aria-hidden className="pointer-events-none absolute right-3 top-3 size-4 text-muted-foreground" />
    </div>
  )
}
