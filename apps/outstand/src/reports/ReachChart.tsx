import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@buildkitgg/shadcn/chart"
import { Bar, ComposedChart, Line, CartesianGrid, ReferenceArea, XAxis, YAxis } from "recharts"
import { boostedReach, dailyResults, dayLabel, type Results, type Traffic } from "./performance"

type ReachChartProps = { rows: Results; cumulative: boolean; traffic: Traffic }

export function ReachChart({ rows, cumulative, traffic }: ReachChartProps) {
  const chart = dailyResults(rows, traffic, cumulative).map((day) => ({ ...day, label: dayLabel(day.date) }))
  const paid = chart.filter((d) => d.paid > 0)
  const split = traffic === "All" && boostedReach(rows) !== undefined
  const peak = Math.max(1, ...chart.map((d) => d.reach))
  const step = 10 ** Math.floor(Math.log10(peak / 3))
  const ceiling = Math.ceil(peak / (3 * step)) * 3 * step
  const ticks = Array.from({ length: 4 }, (_, i) => (ceiling * i) / 3)

  return chart.length > 0 ? (
    <ChartContainer
      config={{
        organic: { label: "Organic", color: "var(--primary)" },
        paid: { label: "Boosted", color: "#4054b2" },
        reach: { label: "Reach", color: traffic === "Boosted" ? "#4054b2" : "var(--primary)" }
      }}
      className="h-[183px] w-full"
    >
      <ComposedChart data={chart} margin={{ left: 0, top: 8, right: 4, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="date"
          tickFormatter={dayLabel}
          scale="band"
          minTickGap={5}
          tickLine={false}
          axisLine={false}
          tickMargin={10}
        />
        <YAxis
          width={46}
          tickLine={false}
          axisLine={false}
          domain={[0, ceiling]}
          ticks={ticks}
          tickMargin={15}
          tickFormatter={(v) => Intl.NumberFormat("en-US", { notation: "compact" }).format(v)}
        />
        <ChartTooltip
          content={
            <ChartTooltipContent labelFormatter={(value) => chart.find((point) => point.date === value)?.label} />
          }
        />
        {cumulative && traffic !== "Organic" && paid.length > 0 && (
          <ReferenceArea
            x1={paid[0].date}
            x2={paid[paid.length - 1].date}
            fill="var(--color-paid)"
            fillOpacity={0.06}
            label={{ value: "Boost starts", position: "insideTopLeft", fill: "var(--color-paid)", offset: 12 }}
          />
        )}
        {cumulative && (
          <Line
            dataKey="reach"
            type="linear"
            stroke="var(--color-reach)"
            strokeWidth={3}
            dot={chart.length <= 20 ? { r: 4, strokeWidth: 0, fill: "var(--color-reach)" } : false}
            isAnimationActive={false}
          />
        )}
        {!cumulative && split && (
          <>
            <Bar
              dataKey="organic"
              stackId="source"
              fill="var(--color-organic)"
              maxBarSize={33}
              isAnimationActive={false}
            />
            <Bar
              dataKey="paid"
              stackId="source"
              fill="var(--color-paid)"
              maxBarSize={33}
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
            />
          </>
        )}
        {!cumulative && !split && (
          <Bar
            dataKey="reach"
            fill="var(--color-reach)"
            maxBarSize={33}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          />
        )}
      </ComposedChart>
    </ChartContainer>
  ) : (
    <p>No daily measurements are available.</p>
  )
}
