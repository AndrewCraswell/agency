import { Button } from "@buildkitgg/shadcn/button"
import { Info } from "lucide-react"
import { comparison } from "../domain/reports"
import { count } from "./performance"

export type Measure = {
  label: string
  value: number | undefined
  previous?: number
  formatted?: string
  detail?: string
}

type PerformanceTotalsProps = {
  measures: Measure[]
  period?: string
  prior?: string
  onExplain?: () => void
}

function change({ value, previous, label }: Measure, period?: string, prior?: string) {
  if (previous === undefined || value === undefined) {
    return undefined
  }

  const absolute = label === "Followers" || label === "Posts"

  const delta = absolute
    ? (value - previous).toLocaleString("en-US", { signDisplay: "exceptZero" })
    : comparison(value, previous)

  if (label === "Followers" && period && !prior) {
    return delta + " in " + period.split(" ")[0]
  }

  return prior ? delta + " vs " + prior : delta
}

export function PerformanceTotals({ measures, period, prior, onExplain }: PerformanceTotalsProps) {
  return (
    <div
      className={
        measures.length === 5 ? "grid grid-cols-[0.93fr_1fr_1fr_1fr_1fr] divide-x" : "grid grid-cols-4 divide-x"
      }
      aria-label="Performance totals"
    >
      {measures.map((item, i) => {
        const note = item.detail ?? change(item, period, prior)
        const value = item.value
        const metric = value !== undefined && item.label !== "Followers" ? count(value) : value?.toLocaleString()

        return (
          <div key={item.label} className={"min-h-24 px-5 max-lg:px-3 " + (measures.length === 5 ? "first:pl-1" : "")}>
            <div className="flex items-center gap-3 h-4 text-[13px] text-muted-foreground">
              {item.label}
              {i === 0 && onExplain && (
                <Button size="icon-xs" variant="ghost" aria-label="Explain reach" onClick={onExplain}>
                  <Info className="size-3.5" />
                </Button>
              )}
            </div>
            <h2 className="my-2 text-3xl max-lg:text-2xl font-bold tracking-normal" title={value?.toLocaleString()}>
              {item.formatted ?? metric ?? "—"}
            </h2>
            {note && (
              <small className={item.previous !== undefined ? "text-[13px] text-primary font-semibold" : "text-[13px]"}>
                {note}
              </small>
            )}
          </div>
        )
      })}
    </div>
  )
}
