import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { Popover, PopoverContent, PopoverTrigger } from "@buildkitgg/shadcn/popover"
import { Download, RefreshCw, Upload, Clock3 } from "lucide-react"
import { useState } from "react"
import type { MetricImport } from "../application/organizationSession"
import { useOrganization } from "../context"
import { bestTime, coverage, freshness, maximumFileSize, measurements, observationFile } from "../domain/analytics"
import { download } from "../print"
import { boostedReach, sourceReach, type Results } from "./performance"

type AnalyticsDataProps = { rows: Results; channel?: string; period?: string }

const stamp = (value?: Date) =>
  value?.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }) ?? "Unavailable"

export function AnalyticsData({ rows, channel, period }: AnalyticsDataProps) {
  const { nameOf, account, data, now, importMetrics } = useOrganization()
  const [pending, setPending] = useState(false)
  const [message, announce] = useState("")
  const [error, showError] = useState("")
  const [file, choose] = useState<File>()
  const { oldest, lastImport } = freshness(rows)
  const { covered, eligible } = coverage(data, rows, period, channel)
  const stale = oldest && now.getTime() - oldest.getTime() > 24 * 60 * 60 * 1000
  const paid = boostedReach(rows)
  const organic = sourceReach(rows, "Organic")
  const scope = { workspaceId: data.selected || undefined, channel }
  const owner = data.selected ? nameOf(data.selected) : "All workspaces"

  const status = oldest
    ? "Measured " + oldest.toLocaleDateString("en-US", { month: "short", day: "numeric" })
    : "Data sources"

  const suggestion = data.selected ? bestTime(data, rows) : undefined
  const sources = rows.filter((r) => r.source === "file").length

  async function update(input?: File) {
    setPending(true)
    announce("")
    showError("")

    try {
      const before = new Map(data.metrics.map((m) => [m.id, m.importedAt]))
      let payload: MetricImport

      if (input) {
        if (input.size > maximumFileSize) {
          throw new Error("Choose a file smaller than 1 MB.")
        }

        const content: unknown = JSON.parse(await input.text())
        const parsed = measurements.safeParse(content)

        if (!parsed.success) {
          throw new Error(
            "Check the file against the downloaded example. Include daily reach and a measurement time for each post."
          )
        }

        payload = { ...scope, source: "file", rows: parsed.data }
      } else {
        payload = { ...scope, source: "sample" }
      }

      const result = await importMetrics(payload)

      const changed = result.document.metrics.filter(
        (m) => !before.has(m.id) || before.get(m.id) !== m.importedAt
      ).length

      announce(changed ? "Updated " + changed + (changed === 1 ? " result." : " results.") : "No newer results found.")
    } catch (e) {
      if (e instanceof SyntaxError) {
        showError("This file isn’t valid JSON. Check the file and try again.")
      } else {
        showError(e instanceof Error ? e.message : "Couldn’t update results. Try again.")
      }
    } finally {
      setPending(false)
    }
  }

  return (
    <Popover
      onOpenChange={(open) => {
        if (!open) {
          choose(undefined)
          announce("")
          showError("")
        }
      }}
    >
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            aria-label="Data sources and freshness"
            className={
              "text-xs ml-auto mr-3 " + (stale ? "text-amber-800 dark:text-amber-300" : "text-muted-foreground")
            }
          />
        }
      >
        <Clock3 />
        <span className="max-[1150px]:hidden">{status}</span>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[408px] max-w-[calc(100vw-2rem)] max-h-[calc(100svh-120px)] overflow-y-auto p-5 gap-5"
      >
        <header className="space-y-1">
          <h2>Data sources</h2>
          <p className="text-muted-foreground text-[13px]">
            {owner} / {channel || "All accounts"}
          </p>
        </header>
        <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-2.5 text-[13px] [&_dd]:font-medium [&_dd]:text-right">
          <dt>Posts measured by channel</dt>
          <dd>
            {covered} of {eligible}
          </dd>
          <dt>Oldest measurement</dt>
          <dd>{stamp(oldest)}</dd>
          <dt>Last import</dt>
          <dd>{stamp(lastImport)}</dd>
          {rows.length > 0 && (
            <>
              <dt>Organic reach</dt>
              <dd>{organic?.toLocaleString() ?? "Unavailable"}</dd>
              <dt>Boosted reach</dt>
              <dd>{paid?.toLocaleString() ?? "Unavailable"}</dd>
            </>
          )}
        </dl>
        {!account.demo && (
          <p className="text-muted-foreground text-[13px]">
            The sandbox checks connected accounts hourly. Lifetime reach appears in totals only.
          </p>
        )}
        {data.selected && !suggestion && (
          <p className="text-muted-foreground text-[13px]">
            To compare posting times, we need at least two measured posts in each of two different hours.
          </p>
        )}
        {suggestion && (
          <div className="grid gap-1">
            <h3>Suggested posting time</h3>
            <p>{String(suggestion.hour).padStart(2, "0")}:00 in the workspace time zone</p>
            <small>
              {(suggestion.rate * 100).toFixed(1)}% engagement by reach across {suggestion.posts} posts. Only hours with
              at least two posts are compared.
            </small>
          </div>
        )}
        {stale && <p className="text-amber-800 dark:text-amber-300">Some measurements are more than a day old.</p>}
        {account.demo && (
          <>
            <div className="grid gap-3 border-t pt-4">
              <h3>Local sample</h3>
              <p className="text-muted-foreground text-[13px]">
                {sources} of {rows.length} results came from a file. Refresh updates sample results for all dates and
                keeps imported results.
              </p>
              <Button variant="secondary" disabled={pending} onClick={() => update()}>
                <RefreshCw className={pending ? "motion-safe:animate-spin" : undefined} />
                Refresh sample data
              </Button>
            </div>
            <div className="grid gap-3 border-t pt-4">
              <Label htmlFor="history-file" className="text-[15px] font-semibold">
                Import historical results
              </Label>
              <p className="text-muted-foreground text-[13px]">
                Use a JSON file under 1 MB. Each entry replaces a post’s daily totals for one channel. Newer file
                entries take priority.
              </p>
              <Input
                id="history-file"
                type="file"
                accept="application/json,.json"
                disabled={pending}
                onChange={(e) => {
                  choose(e.target.files?.[0])
                  showError("")
                  announce("")
                }}
              />
              <div className="flex justify-between gap-3">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!rows.some((r) => r.dailyReach && r.observedAt)}
                  onClick={() => download("outstand-results.json", observationFile(rows))}
                >
                  <Download />
                  Download example
                </Button>
                <Button size="sm" disabled={!file || pending} onClick={() => update(file)}>
                  <Upload />
                  Import file
                </Button>
              </div>
            </div>
          </>
        )}
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        {message && <output className="font-medium text-primary">{message}</output>}
      </PopoverContent>
    </Popover>
  )
}
