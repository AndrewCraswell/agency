import { Badge } from "@buildkitgg/shadcn/badge"
import { Card, CardContent } from "@buildkitgg/shadcn/card"
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@buildkitgg/shadcn/chart"
import { Line, LineChart, CartesianGrid, XAxis, YAxis } from "recharts"
import { count } from "./performance"

type ReachTrendProps = {
  traffic?: string
  days: { label: string; reach: number | null | undefined; prior?: number | null }[]
  period: string
  prior?: string
}

export function ReachTrend({ days, period, prior, traffic = "All" }: ReachTrendProps) {
  const peak = Math.max(1, ...days.map((d) => Math.max(d.reach ?? 0, d.prior ?? 0)))
  const step = 10 ** Math.floor(Math.log10(peak))
  const ceiling = Math.ceil(peak / step) * step
  const ticks = [...new Set(Array.from({ length: 5 }, (_, i) => Math.round((i * ceiling) / 4)))]
  const before = prior && days.some((d) => d.prior !== undefined && d.prior !== null)
  const current = days.filter((d) => d.reach !== undefined && d.reach !== null)
  const interval = Math.max(1, Math.ceil((days.length - 1) / 6))

  return (
    <Card className="pt-5 pb-4">
      <CardContent className="space-y-6 px-5">
        <div className="flex items-center justify-between">
          <h2>{traffic === "All" ? "Daily reach" : traffic + " reach by day"}</h2>
          <div className="flex gap-8 min-[1281px]:mr-28">
            <Badge variant="secondary" className="h-6">
              {before ? period.split(" ")[0] : period}
            </Badge>
            {before && (
              <Badge variant="outline" className="h-6 bg-muted">
                {prior.split(" ")[0]}
              </Badge>
            )}
          </div>
        </div>
        {current.length || before ? (
          <ChartContainer
            config={{
              reach: { label: period, color: "var(--primary)" },
              prior: { label: prior, color: "var(--muted-foreground)" }
            }}
            className="h-[244px] w-full"
          >
            <LineChart data={days} margin={{ top: 8, right: 33, bottom: 12, left: 9 }}>
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                tickMargin={12}
                ticks={days.flatMap((day, index) => (index % interval === 0 ? [day.label] : []))}
                interval="preserveStartEnd"
                minTickGap={12}
              />
              <YAxis
                domain={[0, ceiling]}
                ticks={ticks}
                axisLine={false}
                tickLine={false}
                tickMargin={ticks.some((n) => n >= 1000 && n < 10_000) ? 10 : 19}
                tickFormatter={count}
                width={44}
              />
              <ChartTooltip content={<ChartTooltipContent />} />
              {before && (
                <Line
                  dataKey="prior"
                  stroke="var(--color-prior)"
                  strokeDasharray="5 4"
                  strokeWidth={2}
                  strokeOpacity={0.4}
                  dot={days.filter((d) => d.prior !== undefined && d.prior !== null).length === 1}
                  isAnimationActive={false}
                />
              )}
              <Line
                dataKey="reach"
                stroke="var(--color-reach)"
                strokeWidth={3}
                isAnimationActive={false}
                dot={current.length === 1}
              />
            </LineChart>
          </ChartContainer>
        ) : (
          <p>No daily measurements are available.</p>
        )}
      </CardContent>
    </Card>
  )
}
