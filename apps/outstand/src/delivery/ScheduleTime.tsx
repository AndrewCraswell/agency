import { Button } from "@buildkitgg/shadcn/button"
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@buildkitgg/shadcn/chart"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { CalendarClock, Sparkles } from "lucide-react"
import { useState } from "react"
import { Bar, BarChart, XAxis } from "recharts"
import { useOrganization } from "../context"
import { workspaceZone } from "../domain/clock.ts"
import { zoneName } from "../domain/dates"
import { nextSlot } from "../domain/postingTimes"
import { localDate, plusDays, validSchedule } from "../domain/posts"
import { Choice } from "../ui/Choice"
import { DateTimeFields } from "./DateTimeFields"

export function ScheduleTime({ parent }: { parent: string }) {
  const { account, data, setDraft, go, draft: p, now, posts, queries } = useOrganization()
  const [time, choose] = useState(p.date)

  const planned = posts.filter(
    (item) => item.id !== p.id && item.workspaceId === p.workspaceId && item.status === "Scheduled"
  )

  function nextAvailable(hour: number) {
    return Array.from(
      { length: planned.length + 2 },
      (_, i) => localDate(plusDays(now, i)) + "T" + String(hour).padStart(2, "0") + ":00"
    ).find(
      (v) =>
        validSchedule(v, now.getTime(), workspaceZone(data.preferences, p.workspaceId)) &&
        !planned.some((post) => post.date.startsWith(v))
    )
  }

  const [schedule, selectSchedule] = useState(p.channels[0] ?? "")

  const saved = nextSlot(data.preferences, now, p.workspaceId, schedule, planned)
  const next = saved ?? nextAvailable(9)

  const published = new Map(
    posts
      .filter((item) => item.workspaceId === p.workspaceId && item.status === "Published" && item.date)
      .map((item) => [item.id, new Date(item.date).getHours()])
  )

  const hours = new Map<number, { count: number; total: number }>()

  for (const metric of queries.results(p.workspaceId)) {
    const hour = published.get(metric.post)

    if (hour === undefined || !Number.isFinite(hour) || !p.channels.includes(metric.channel)) {
      continue
    }

    const bucket = hours.get(hour) ?? { count: 0, total: 0 }
    bucket.count++
    bucket.total += metric.engagements
    hours.set(hour, bucket)
  }

  const chart = [...hours]
    .toSorted(([a], [b]) => a - b)
    .map(([hour, bucket]) => ({
      hour,
      label: new Date(now.getFullYear(), now.getMonth(), 1, hour).toLocaleTimeString("en-US", { hour: "numeric" }),
      average: Math.round(bucket.total / bucket.count)
    }))

  const best = chart.toSorted((a, b) => b.average - a.average)[0]
  const [mode, setMode] = useState("Pick a time")

  const suggested = best && nextAvailable(best.hour)

  if (account.session?.access === "Contributor") {
    return null
  }

  return (
    <>
      <Tabs
        value={mode}
        onValueChange={(m) => {
          setMode(m)

          if (m === "Best time" && suggested) {
            choose(suggested)
          }

          if (m === "Next slot" && next) {
            choose(next)
          }
        }}
      >
        <TabsList aria-label="Scheduling mode" className="w-full mt-3 [&_button]:text-[13px] [&_button]:font-semibold">
          <TabsTrigger disabled={!suggested} value="Best time">
            {chart.length === 1 ? "Past engagement" : "Best time"}
          </TabsTrigger>
          <TabsTrigger value="Pick a time">Pick a time</TabsTrigger>
          <TabsTrigger value="Next slot" disabled={!next}>
            Next slot
          </TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="space-y-4 mt-6">
        <h3 className="text-[15px]">{zoneName(now, workspaceZone(data.preferences, p.workspaceId))}</h3>
        <DateTimeFields
          label="Schedule"
          value={time}
          onChange={(v) => {
            setMode("Pick a time")
            choose(v)
          }}
        />
      </div>
      {mode === "Next slot" && (
        <p className="p-4 rounded-lg bg-secondary text-secondary-foreground">
          {saved ? "Next available time in the saved schedule." : "Next free morning at 9 AM for this client."}
        </p>
      )}
      {mode !== "Next slot" && best ? (
        <section className="grid gap-5 mt-[23px]">
          <small>Average engagements by posting hour</small>
          <ChartContainer
            config={{ average: { label: "Engagements", color: "var(--primary)" } }}
            className="h-[147px] w-full"
          >
            <BarChart
              data={Array.from({ length: 24 }, (_, hour) => ({
                hour,
                label: new Date(now.getFullYear(), now.getMonth(), 1, hour).toLocaleTimeString("en-US", {
                  hour: "numeric"
                }),
                average: chart.find((c) => c.hour === hour)?.average,
                fill:
                  hour === best.hour ? "var(--primary)" : "color-mix(in srgb, var(--primary) 32%, var(--background))"
              })).filter(
                (item) =>
                  item.hour >= Math.min(6, chart[0].hour) && item.hour <= Math.max(18, chart[chart.length - 1].hour)
              )}
            >
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                interval="preserveStartEnd"
                minTickGap={36}
                tickMargin={9}
              />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey="average" fill="var(--color-average)" isAnimationActive={false} maxBarSize={32} radius={4} />
            </BarChart>
          </ChartContainer>
          <div className="flex flex-wrap gap-x-3 items-center justify-between bg-secondary text-secondary-foreground rounded-lg px-4 py-2 min-h-[46px]">
            <p className="flex gap-3 items-center text-[13px]">
              <Sparkles size={16} className="shrink-0" />
              {best.label} averaged {best.average.toLocaleString()} engagements.
            </p>
            {suggested && suggested !== time && (
              <Button
                className="px-0"
                variant="link"
                size="sm"
                aria-label={"Use next available " + best.label}
                onClick={() => choose(suggested)}
              >
                Use {best.label}
              </Button>
            )}
          </div>
        </section>
      ) : (
        <div className="space-y-3">
          <h3>Upcoming posts</h3>
          {planned
            .filter((item) => validSchedule(item.date, now.getTime(), workspaceZone(data.preferences, p.workspaceId)))
            .toSorted((a, b) => a.date.localeCompare(b.date))
            .slice(0, 5)
            .map((item) => (
              <div key={item.id} className="py-3 border-b grid gap-1">
                <b>{item.title}</b>
                <small>{new Date(item.date).toLocaleString()}</small>
              </div>
            ))}
        </div>
      )}
      <div className="grid gap-2 mt-4 [&_select]:w-full [&_select]:h-10 [&>div]:w-full">
        <h3 className="text-[13px]">Saved schedule</h3>
        <Choice
          value={schedule}
          options={p.channels}
          onChange={(value) => {
            selectSchedule(value)
            setMode("Pick a time")
          }}
          label="Saved schedule"
        />
        {saved && (
          <Button
            variant="link"
            className="justify-start px-0"
            size="sm"
            onClick={() => {
              choose(saved)
              setMode("Next slot")
            }}
          >
            Use {new Date(saved).toLocaleString("en-US", { weekday: "long", hour: "numeric", minute: "2-digit" })}
          </Button>
        )}
      </div>
      <div className="flex gap-3 items-start mt-2">
        <CalendarClock className="size-4 text-primary" />
        <div className="grid gap-2">
          <h3 className="text-[13px]">Save this time to your draft</h3>
          <small>Automatic publishing is off. Review the post before scheduling it.</small>
        </div>
      </div>
      <div className="flex justify-end gap-3 mt-auto pt-[22px] border-t [&>button]:text-[13px]">
        <Button variant="outline" className="w-[86px]" onClick={() => go(parent)}>
          Cancel
        </Button>
        <Button
          className="w-40"
          disabled={!validSchedule(time, now.getTime(), workspaceZone(data.preferences, p.workspaceId))}
          onClick={() => {
            setDraft({ ...p, date: time })
            go(parent)
          }}
        >
          Save time
        </Button>
      </div>
    </>
  )
}
