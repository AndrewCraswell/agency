import { comparison, previousMonthLabel, totals } from "../domain/reports"
import { reportSetting, sectionsFor, measureLabel } from "../domain/reportSettings"
import { reportDelivery } from "../domain/reportSnapshot"
import { useReportPosts } from "./ReportPosts"
import { useReportContext } from "./useReportContext"

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 })

export function ReportSummary() {
  const {
    report,
    queries: { reportMetrics },
    data
  } = useReportContext()

  const month = report.period.split(" ")[0]
  const ranked = useReportPosts()
  const cover = ranked.find((p) => p.media)?.media
  const summary = report.snapshot ?? totals(reportMetrics)

  const previous =
    data.preferences[reportSetting(report.id, "compare")] !== "off" ? report.snapshot?.previous : undefined

  const results =
    data.preferences[reportSetting(report.id, "deliveryNotes")] !== "off" ? reportDelivery(data, report) : undefined

  const article = results?.rows.find((r) => r.name === "Blog articles" || r.name === "Blog article")
  const fields = { Reach: "reach", Engagements: "engagements", Clicks: "clicks", Followers: "followers" } as const

  const formats = results && [
    ...(results.videos === undefined
      ? [["Social posts", results.formats.Social]]
      : [
          ["Photos", results.formats.Social - results.videos],
          ["Videos", results.videos]
        ]),
    ["Text posts", results.formats.Text],
    [results.formats.Article === 1 ? "Blog article" : "Blog articles", results.formats.Article]
  ]

  return (
    <>
      <section className="flex items-stretch border-b">
        <div className="grow min-w-0 px-10 pt-14 pb-[25px]">
          <h1 className="font-serif text-[50px] font-medium leading-[1.1] wrap-anywhere">
            {report.sentAt ? month + " in review" : report.title}
          </h1>
          <p className="text-[19px] leading-[26px] whitespace-pre-wrap wrap-anywhere mt-[38px]">{report.body}</p>
          {results && results.planned > 0 && (
            <div className="text-[#864327] dark:text-orange-200 mt-9 space-y-3">
              <p className="text-[17px] font-semibold">
                {results.published} of {results.planned} planned posts published
                {results.formats.Article === 1 ? ", including one article" : ""}
              </p>
              {article && article.pending > 0 && (
                <p className="text-base">
                  {article.pending === 1
                    ? "One more article is ready for your review."
                    : article.pending + " articles are ready for your review."}
                </p>
              )}
            </div>
          )}
        </div>
        {cover && (
          <div className="w-[36.1%] relative min-h-[348px] shrink-0">
            <img alt={cover.alt} src={cover.src} className="absolute inset-0 size-full object-cover object-top" />
          </div>
        )}
      </section>
      <section className="px-10">
        {report.snapshot || reportMetrics.length ? (
          <div className="flex divide-x pt-10 pb-[37px] min-h-[174px] border-b">
            {sectionsFor(report).map((label) => {
              const key = fields[label],
                value = summary[key],
                prior = previous?.[key]

              return (
                <div className="flex-1 grid gap-2 pl-5 first:pl-1" key={label}>
                  <small>{measureLabel(label)}</small>
                  <strong className="text-3xl font-bold tracking-tight">
                    {key === "clicks" || key === "followers" ? value.toLocaleString() : compact.format(value)}
                  </strong>
                  {prior !== undefined && (
                    <span className={value >= prior ? "text-[13px] text-primary" : "text-[13px] text-muted-foreground"}>
                      {key === "followers"
                        ? (value - prior).toLocaleString("en-US", { signDisplay: "exceptZero" }) + " in " + month
                        : comparison(value, prior) + " vs " + previousMonthLabel(report.period).split(" ")[0]}
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        ) : (
          <p className="py-8">No measurements for posts published in {report.period}.</p>
        )}
        {formats && (
          <div className="grid grid-cols-[58%_1fr] gap-10 pt-9 pb-7">
            <section className="space-y-8">
              <h3 className="text-[11px] font-semibold uppercase tracking-widest text-[#793b23] dark:text-orange-200">
                Content delivered
              </h3>
              <div className="flex">
                {formats.map(([name, amount]) => (
                  <div key={name} className="flex-1 grid gap-2">
                    <strong className="text-[26px]">{amount}</strong>
                    <small>{name}</small>
                  </div>
                ))}
              </div>
            </section>
            <section className="space-y-4">
              <h3>Reporting notes</h3>
              <p className="text-muted-foreground">
                Cross-posts count once. Social reach can include the same person on two networks.
              </p>
            </section>
          </div>
        )}
      </section>
    </>
  )
}
