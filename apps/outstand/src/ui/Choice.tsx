import { NativeSelect, NativeSelectOption } from "@buildkitgg/shadcn/native-select"

export function Choice({
  value,
  options,
  onChange,
  label
}: {
  value: string
  options: string[]
  onChange: (v: string) => void
  label: string
}) {
  return (
    <NativeSelect aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => (
        <NativeSelectOption key={o}>{o}</NativeSelectOption>
      ))}
    </NativeSelect>
  )
}
