import { Button } from "@buildkitgg/shadcn/button"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { NativeSelect, NativeSelectOption } from "@buildkitgg/shadcn/native-select"
import { Popover, PopoverTrigger, PopoverTitle, PopoverContent } from "@buildkitgg/shadcn/popover"
import { CircleCheck, Info } from "lucide-react"
import { useId, useState } from "react"
import { reportExtras, measures, measureLabel, type ReportLayout, validLayout } from "../domain/reportSettings"

type LayoutPickerProps = {
  value: ReportLayout
  onChange: (layout: ReportLayout) => void
  image?: string
  month: string
  title: string
  color?: string
}

export function LayoutPicker({ value, onChange, image, month, title, color }: LayoutPickerProps) {
  const [editing, setEditing] = useState(false)
  const targetError = useId()
  const invalid = !validLayout(value)
  const target = value.target && !editing && !invalid ? Number(value.target).toLocaleString("en-US") : value.target
  const update = (part: Partial<ReportLayout>) => onChange({ ...value, ...part })

  return (
    <div className="grid gap-9 min-w-0">
      <fieldset className="min-w-0">
        <legend className="font-semibold text-lg mb-4">Layout</legend>
        <div className="grid grid-cols-2 max-sm:grid-cols-1 gap-4">
          {["Visual", "Editorial"].map((layout) => {
            const visual = layout === "Visual"
            const selected = layout === value.layout

            return (
              <Button
                key={layout}
                type="button"
                variant={selected ? "secondary" : "outline"}
                aria-pressed={selected}
                aria-label={layout}
                className={
                  "min-w-0 h-auto block px-[13px] py-3.5 shadow-none text-left whitespace-normal " +
                  (selected ? "border-primary" : "")
                }
                onClick={() => update({ layout })}
              >
                <span aria-hidden className="block h-[118px] border p-3 rounded-lg bg-[#fffaf4] text-[#492f24]">
                  <span className="block h-3.5 rounded-xs bg-[#492f24] mb-2.5" style={{ backgroundColor: color }} />
                  <span className="flex gap-2 items-center">
                    <span className="grid gap-1.5 min-w-0 grow">
                      <span className="font-serif text-base leading-[18px] line-clamp-2 wrap-anywhere">
                        {visual ? month + " in review" : title}
                      </span>
                      <span className="h-1 w-[90%] bg-[#c8b9a8]" />
                      <span className="h-1 bg-[#c8b9a8]" />
                      <span className="h-1 w-2/3 bg-[#c8b9a8]" />
                    </span>
                    {visual && image && <img alt="" src={image} className="w-[38%] h-[70px] rounded-sm object-cover" />}
                  </span>
                </span>
                <span className="mt-4 flex items-center justify-between font-semibold text-[15px]">
                  {layout}
                  {selected && <CircleCheck />}
                </span>
                <small className="block mt-1 font-normal">
                  {visual ? "Lead with a photo" : "Lead with a headline"}
                </small>
              </Button>
            )
          })}
        </div>
      </fieldset>
      <fieldset>
        <legend className="font-semibold text-lg mb-3">Primary goal</legend>
        <div className="grid gap-3 sm:grid-cols-[1.35fr_1fr]">
          <NativeSelect
            aria-label="Primary goal"
            value={value.goal}
            className="w-full [&_select]:h-10"
            onChange={(e) => update({ goal: e.target.value })}
          >
            {measures.map((m) => (
              <NativeSelectOption value={m} key={m}>
                {measureLabel(m)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <Input
            aria-label="Target"
            placeholder="Optional target"
            className="h-10"
            inputMode="numeric"
            aria-invalid={invalid}
            aria-describedby={invalid ? targetError : undefined}
            value={target}
            onFocus={() => setEditing(true)}
            onBlur={() => setEditing(false)}
            onChange={(e) => {
              const raw = e.target.value
              setEditing(true)
              update({ target: /^\d{1,3}(,\d{3})+$/.test(raw) ? raw.replaceAll(",", "") : raw })
            }}
          />
        </div>
        {invalid && (
          <small id={targetError} role="alert" className="block mt-2 text-destructive">
            Enter a whole number greater than zero.
          </small>
        )}
      </fieldset>
      <fieldset>
        <legend className="w-full font-semibold text-lg mb-5">
          <span className="flex flex-wrap items-center justify-between">
            Measures
            {value.extras && (
              <Popover>
                <PopoverTrigger render={<Button size="xs" variant="ghost" className="text-primary font-medium" />}>
                  Sections and branding
                </PopoverTrigger>
                <PopoverContent
                  align="end"
                  className="w-[min(420px,90vw)] max-h-[min(80svh,var(--available-height))] overflow-y-auto"
                >
                  <PopoverTitle>Report sections and branding</PopoverTitle>
                  <div className="grid gap-4 pt-4 sm:grid-cols-2 motion-safe:animate-reveal">
                    {reportExtras.map(([key, label]) => {
                      const hidden = key === "topPosts" && !value.sections.includes("Reach")

                      return (
                        <Label key={key}>
                          <Checkbox
                            disabled={hidden}
                            checked={!hidden && !!value.extras?.[key]}
                            onCheckedChange={(checked) => update({ extras: { ...value.extras, [key]: checked } })}
                          />
                          {key === "compare" && (value.comparisonMonths ?? 1) > 1
                            ? "Compare with an earlier month"
                            : label}
                        </Label>
                      )
                    })}
                  </div>
                </PopoverContent>
              </Popover>
            )}
          </span>
        </legend>
        <div className="grid grid-cols-2 max-[420px]:grid-cols-1 gap-x-3 gap-y-6 [&_label]:gap-3 [&_label]:font-normal [&_label]:leading-5">
          {measures.map((m) => (
            <Label key={m}>
              <Checkbox
                checked={value.sections.includes(m)}
                disabled={value.sections.length === 1 && value.sections.includes(m)}
                onCheckedChange={(v) =>
                  update({ sections: v ? [...value.sections, m] : value.sections.filter((name) => name !== m) })
                }
              />
              {m === "Clicks" ? "Link clicks" : m}
            </Label>
          ))}
          <Label>
            <Checkbox checked={value.boost} onCheckedChange={(boost) => update({ boost })} />
            Boost spend
          </Label>
          <Label>
            <Checkbox checked={value.deliveryNotes} onCheckedChange={(deliveryNotes) => update({ deliveryNotes })} />
            Delivery
          </Label>
        </div>
      </fieldset>

      {value.layout === "Editorial" && !!value.target && !value.sections.includes(value.goal) && (
        <output className="text-sm text-muted-foreground">
          Select {measureLabel(value.goal).toLowerCase()} under Measures to show this target.
        </output>
      )}
      <p className="rounded-lg px-3.5 py-[13px] bg-secondary text-secondary-foreground flex items-center gap-3 text-[13px]">
        <Info size={16} className="shrink-0" />
        Articles count toward delivery. Social metrics appear separately.
      </p>
    </div>
  )
}
