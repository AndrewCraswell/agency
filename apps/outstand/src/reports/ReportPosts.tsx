import { FileText, Type, Image } from "lucide-react"
import { topPosts } from "../domain/reportSnapshot"
import { useReportContext } from "./useReportContext"

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 })

export function useReportPosts() {
  const {
    report,
    queries: { reportMetrics, posts },
    data
  } = useReportContext()

  const ranked = report.snapshot?.topPosts ?? topPosts(posts, reportMetrics)

  return ranked.map((row) => ({
    ...row,
    media: data.media.find((m) => m.workspaceId === report.workspaceId && m.id === row.asset)
  }))
}

export function ReportPosts({ rows }: { rows: ReturnType<typeof useReportPosts> }) {
  return (
    <section className="grid gap-4">
      <h2 className="mb-2">Top posts</h2>
      {!rows.length && <p>No measurements for this month.</p>}
      {rows.map(({ title, reach, format, media }, i) => {
        const Icon = format === "Text" ? Type : Image

        return (
          <div className="flex items-center gap-3.5 min-h-[50px] pr-2" key={i}>
            {media ? (
              <img alt={media.alt} src={media.src} className="shrink-0 w-[52px] h-[49px] rounded-lg object-cover" />
            ) : (
              <span className="inline-grid place-items-center shrink-0 w-[52px] h-[49px] rounded-lg bg-secondary text-secondary-foreground">
                {format === "Article" ? <FileText size={16} /> : <Icon size={16} />}
              </span>
            )}
            <div className="grow min-w-0 grid gap-1">
              <h3 className="wrap-anywhere">{title}</h3>
              <small>{format}</small>
            </div>
            <strong title={reach.toLocaleString() + " reach"}>{compact.format(reach)}</strong>
          </div>
        )
      })}
    </section>
  )
}
