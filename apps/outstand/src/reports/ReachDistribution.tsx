import type { Organization } from "../domain/model"
import { byChannel, totals } from "../domain/reports"
import { percent } from "../domain/reportSnapshot"

const colors = ["bg-emerald-300", "bg-blue-300", "bg-amber-300", "bg-violet-300", "bg-rose-300"]
const strong = ["bg-primary", "bg-indigo-600", "bg-amber-500", "bg-violet-500", "bg-rose-500"]

export function ReachDistribution({ rows, inverse = false }: { rows: Organization["metrics"]; inverse?: boolean }) {
  const channels = byChannel(rows)
  const reach = totals(rows).reach
  const swatch = (i: number) => (inverse ? colors : strong)[i % colors.length]

  return (
    <>
      {reach > 0 && (
        <div aria-hidden="true" className="flex rounded-md overflow-hidden divide-x h-3">
          {channels.map((c, i) => (
            <span key={c.channel} className={swatch(i)} style={{ width: (c.reach * 100) / reach + "%" }} />
          ))}
        </div>
      )}
      <div className={inverse ? "grid grid-cols-2 gap-x-5 gap-y-1.5" : "grid gap-4"}>
        {channels.map((c, i) => (
          <div
            key={c.channel}
            className={inverse ? "grid grid-cols-[auto_1fr] gap-x-2 items-center" : "flex items-center gap-3"}
          >
            <span className={"size-3 rounded-[3px] " + swatch(i)} aria-hidden="true" />
            <b className="grow font-medium">{c.channel}</b>
            <span className="col-start-2">{c.reach.toLocaleString()}</span>
            {!inverse && <span className="tabular-nums w-14 text-right">{percent(c.reach, reach)}</span>}
          </div>
        ))}
      </div>
    </>
  )
}
