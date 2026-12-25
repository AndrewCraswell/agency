import { Button } from "@buildkitgg/shadcn/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@buildkitgg/shadcn/card"
import { Progress } from "@buildkitgg/shadcn/progress"
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell } from "@buildkitgg/shadcn/table"
import { FileText, Info, ArrowLeft, Replace, ChartNoAxesCombined, ExternalLink, Play } from "lucide-react"
import { z } from "zod"
import { appendComparison } from "../application/reportDrafts"
import { useOrganization } from "../context"
import type { Organization } from "../domain/model"
import { byChannel, monthLabel } from "../domain/reports"
import { percent, videoResults } from "../domain/reportSnapshot"
import { Channels } from "../planner/Channels"
import { Artwork } from "../ui/Artwork"
import { count, dateRange, dayLabel, videoInsight } from "./performance"

type VideoComparisonProps = { rows: Organization["metrics"] }

export function VideoComparison({ rows }: VideoComparisonProps) {
  const { posts, go, data, edit, nameOf, change } = useOrganization()
  const ranked = videoResults(posts, rows)
  const selection = data.preferences.comparedVideos
  const selectionIds = z.array(z.string()).length(2).safeParse(selection?.split(","))
  const chosen = selectionIds.success ? ranked.filter((v) => selectionIds.data.includes(v.post.id)) : ranked.slice(0, 2)
  const [first, second] = chosen

  const draftReport =
    first && second && first.post.workspaceId === second.post.workspaceId
      ? data.reports.find(
          (report) =>
            !report.sentAt &&
            report.workspaceId === first.post.workspaceId &&
            chosen.every((row) => monthLabel(new Date(row.post.date)) === report.period)
        )
      : undefined

  const comparison = chosen
    .map((row) => "“" + row.post.title + "” received " + row.clicks.toLocaleString() + " link clicks.")
    .join(" ")

  const canAppend =
    draftReport && !draftReport.body.includes(comparison) && draftReport.body.length + 2 + comparison.length <= 60000

  return (
    <>
      <header className="flex items-start gap-3 pt-3 pb-4">
        <Button
          variant="ghost"
          aria-label="Back to posts"
          size="icon-sm"
          className="text-primary"
          onClick={() => go("09.20")}
        >
          <ArrowLeft />
        </Button>
        <div className="grow grid gap-2">
          <h1 className="font-normal">Compare videos</h1>
          <span>
            {data.selected ? nameOf(data.selected) : "All workspaces"} /{" "}
            {dateRange(data.preferences.analyticsMonth || "All dates")}
          </span>
        </div>
        <Button className="mt-1 w-46" variant="outline" onClick={() => go("09.20")}>
          <Replace />
          Change selection
        </Button>
        <span
          title={
            canAppend
              ? "Add the comparison to " + draftReport.title
              : "Choose two videos from one workspace with a draft report for the same month."
          }
        >
          <Button
            className="w-50 mt-1"
            disabled={!canAppend}
            onClick={() => {
              if (!draftReport || !canAppend) {
                return
              }

              change((w) => appendComparison(w, draftReport.id, comparison), "Added video comparison")
              go("09.09", { report: draftReport.id })
            }}
          >
            <FileText />
            Add to report
          </Button>
        </span>
      </header>
      {first && second ? (
        <>
          <div className="grid grid-cols-2 gap-5">
            {chosen.map(({ post, clicks, reach, engagements }) => (
              <Card key={post.id} className="min-h-[609px] pt-5">
                <CardHeader className="px-[22px] relative">
                  <Button
                    className="absolute right-6 top-0 text-primary"
                    size="icon-sm"
                    variant="ghost"
                    aria-label={"View results for " + post.title}
                    onClick={() => edit(post, "09.04")}
                  >
                    <ExternalLink />
                  </Button>
                  <CardTitle className="text-xl truncate font-semibold">{post.title}</CardTitle>
                  <CardDescription>
                    {dayLabel(post.date)} /{" "}
                    {new Intl.ListFormat("en-US").format(rows.filter((r) => r.post === post.id).map((r) => r.channel))}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 px-[22px]">
                  <div className="flex gap-6">
                    <Button
                      variant="ghost"
                      aria-label={"View post " + post.title}
                      className="relative w-[150px] max-lg:w-24 h-[162px] shrink-0 p-0"
                      onClick={() => edit(post, "09.17")}
                    >
                      <Artwork post={post} cover />
                      <span className="absolute grid place-items-center size-10 rounded-full bg-black/60 text-white">
                        <Play size={17} />
                      </span>
                    </Button>
                    <div className="flex flex-col items-start">
                      <h3>Caption</h3>
                      <p className="mt-3 line-clamp-4 text-[15px]">{post.body}</p>
                      <Button className="mt-auto px-0" variant="link" onClick={() => edit(post, "09.17")}>
                        Open published post
                      </Button>
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-3 border-t pt-6">
                    {Object.entries({
                      Reach: count(reach),
                      Engagements: engagements,
                      "Link clicks": clicks,
                      "Clicks / reach": reach ? ((clicks * 100) / reach).toFixed(2) + "%" : "—"
                    }).map(([label, n]) => (
                      <div key={label}>
                        <small>{label}</small>
                        <h2 className={"text-2xl mt-2 " + (label === "Link clicks" ? "text-primary" : "")}>
                          {n.toLocaleString()}
                        </h2>
                      </div>
                    ))}
                  </div>
                  <Progress
                    className={post.id === first.post.id ? "h-2" : "h-2 [--primary:#6397d0]"}
                    aria-label="Link clicks relative to the leading video"
                    value={(100 * clicks) / Math.max(first.clicks, second.clicks, 1)}
                  />
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {["Channel", "Reach", "Rate", "Clicks"].map((name) => (
                          <TableHead key={name}>{name}</TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {byChannel(rows.filter((r) => r.post === post.id)).map((row) => (
                        <TableRow key={row.channel}>
                          <TableCell className="py-4">
                            <span className="inline-flex items-center gap-3">
                              <Channels names={[row.channel]} />
                              {row.channel}
                            </span>
                          </TableCell>
                          <TableCell>{row.reach.toLocaleString()}</TableCell>
                          <TableCell>{percent(row.engagements, row.reach).replace(".0%", "%")}</TableCell>
                          <TableCell>{row.clicks.toLocaleString()}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            ))}
          </div>
          <div className="flex mt-6 items-center gap-4 rounded-xl bg-secondary text-secondary-foreground px-6 py-4">
            <ChartNoAxesCombined />
            <div className="grow">
              <h2>{videoInsight(first, second)}</h2>
              <p className="mt-2">
                Engagement rates were {percent(first.engagements, first.reach)} and{" "}
                {percent(second.engagements, second.reach)}.
              </p>
            </div>
            <Button variant="outline" className="w-[195px] text-[13px]" onClick={() => go("09.19")}>
              <Info />
              How metrics work
            </Button>
          </div>
        </>
      ) : (
        <p>Choose two videos with results for the selected workspaces and dates.</p>
      )}
    </>
  )
}
