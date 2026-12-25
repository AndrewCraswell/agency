import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"

export function Field({
  label,
  value,
  onChange,
  type = "text"
}: {
  label: string
  value: string
  onChange: (text: string) => void
  type?: string
}) {
  return (
    <Label className="grid gap-2">
      {label}
      <Input aria-label={label} type={type} value={value} onChange={(e) => onChange(e.target.value)} />
    </Label>
  )
}
