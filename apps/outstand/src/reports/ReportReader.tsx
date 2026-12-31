import { targetLabel } from "../domain/clientCopy"
import { comparison, previousMonthLabel, totals } from "../domain/reports"
import { enabled, sectionsFor, reportSetting } from "../domain/reportSettings"
import { reportDelivery } from "../domain/reportSnapshot"
import { contrast } from "../library/contrast"
import { Face } from "../ui/Face"
import { DeliverySummary } from "./DeliverySummary"
import { EditorialPage, ReportHighlights } from "./ReportPages"
import { ReportPosts, useReportPosts } from "./ReportPosts"
import { ReportSummary } from "./ReportSummary"
import { ReportToolbar } from "./ReportToolbar"
import { useReportContext } from "./useReportContext"

export function ReportReader() {
  const { queries, report, id, data, nameOf, account } = useReportContext()
  const { reportMetrics } = queries
  const workspaceName = nameOf(report.workspaceId)
  const brand = queries.workspaces.find((c) => c.id === report.workspaceId)
  const summary = report.snapshot ?? totals(reportMetrics)
  const ranked = useReportPosts()

  const authoredNext = enabled(data, report.id, "showNext") && data.preferences[reportSetting(report.id, "nextSteps")]
  const editorial = id === "09.14"
  const intro = id === "09.10"
  const highlights = id === "09.11"
  const delivery = id === "09.18"

  const sectionPadding = delivery ? "space-y-9 px-10 pt-[47px]" : "px-10"
  const showNotes = data.preferences[reportSetting(report.id, "deliveryNotes")] !== "off"
  const results = reportDelivery(data, report)
  const sections = sectionsFor(report)

  const previous = enabled(data, report.id, "compare") ? report.snapshot?.previous : undefined

  const prior = {
    Reach: previous?.reach,
    Engagements: previous?.engagements,
    Clicks: previous?.clicks,
    Followers: previous?.followers
  }

  const amounts = {
    Reach: summary.reach,
    Engagements: summary.engagements,
    Clicks: summary.clicks,
    Followers: summary.followers
  }

  const branded = enabled(data, report.id, "branding")
  const accent = branded ? brand?.colors?.[0] : undefined

  return (
    <main
      className={"dark:bg-background min-h-screen pb-10 print:bg-white " + (delivery ? "bg-[#f3f1ec]" : "bg-[#f4f0eb]")}
    >
      <ReportToolbar />
      <article aria-label="Printable report" className="hidden print:block space-y-8 bg-white text-black p-6">
        <header className="flex items-center justify-between gap-4 border-b-4 py-5" style={{ borderColor: accent }}>
          <strong>{workspaceName}</strong>
          <span>{report.period}</span>
          <span>{data.name}</span>
        </header>
        {account.demo && <p>Sample report</p>}
        <h1 className="font-serif text-4xl wrap-anywhere">{report.title}</h1>
        <p className="whitespace-pre-wrap wrap-anywhere leading-relaxed">{report.body}</p>
        {report.snapshot || reportMetrics.length ? (
          <section className="break-inside-avoid border-y py-6 grid gap-5">
            <div className="flex justify-between gap-2">
              {sections.map((label) => {
                const baseline = prior[label]
                const target = targetLabel(data, report.id, label)

                return (
                  <div className="grid gap-2" key={label}>
                    <span>{label}</span>
                    <strong className="text-2xl">{amounts[label].toLocaleString()}</strong>
                    {target && <span>{target}</span>}
                    {baseline !== undefined && <span>{comparison(amounts[label], baseline)}</span>}
                  </div>
                )
              })}
            </div>
            {previous && (
              <p>
                Compared with posts published in {report.snapshot?.priorPeriod ?? previousMonthLabel(report.period)}.
              </p>
            )}
            {report.snapshot?.capturedAt && (
              <p>Results saved {new Date(report.snapshot.capturedAt).toLocaleDateString()}.</p>
            )}
          </section>
        ) : (
          <p>No measurements for posts published in {report.period}.</p>
        )}
        {sections.includes("Reach") && enabled(data, report.id, "topPosts") && ranked.length > 0 && (
          <div className="break-inside-avoid">
            <ReportPosts rows={ranked} />
          </div>
        )}
        {showNotes && results && (results.planned > 0 || results.rows.length > 0) && (
          <section className="break-inside-avoid">
            <DeliverySummary results={results} />
          </section>
        )}
        {enabled(data, report.id, "channels") && report.snapshot?.channels?.length ? (
          <section className="break-inside-avoid space-y-3">
            <h2>Results by channel</h2>
            {report.snapshot.channels.map((c) => (
              <p key={c.name}>
                {c.name} /{" "}
                {sections
                  .map(
                    (k) =>
                      k +
                      " " +
                      { Reach: c.reach, Engagements: c.engagements, Clicks: c.clicks, Followers: c.followers }[
                        k
                      ].toLocaleString()
                  )
                  .join(" / ")}
              </p>
            ))}
          </section>
        ) : null}
        {enabled(data, report.id, "boost") && report.snapshot?.boost && (
          <p>
            Boost spend for {report.snapshot.boost.title} / ${report.snapshot.boost.spendUsd.toLocaleString()}
          </p>
        )}
        {authoredNext && (
          <section className="space-y-3">
            <h2>Next steps</h2>
            <p className="whitespace-pre-wrap wrap-anywhere">{authoredNext}</p>
          </section>
        )}
      </article>
      <article
        key={id}
        className={
          "max-w-[1060px] min-h-[826px] mx-auto text-[#38251d] dark:bg-card dark:text-foreground overflow-hidden rounded-xl shadow-lg print:hidden motion-safe:animate-reveal " +
          (editorial || delivery ? "bg-[#fffcf7]" : "bg-[#fffdf9]")
        }
      >
        <div
          className={
            "flex items-center gap-4 " +
            (editorial || delivery ? "mx-10 min-h-[96px] " : "px-8 min-h-[78px] ") +
            (editorial || delivery ? "border-b" : "bg-foreground text-background")
          }
          style={!editorial && !delivery && accent ? { backgroundColor: accent, color: contrast(accent) } : undefined}
        >
          {branded && <Face name={workspaceName} large />}
          <strong className="grow text-xl">{workspaceName}</strong>
          <span className="text-base">{report.period}</span>
          <span>/</span>
          <span className="mr-14 text-base">{data.name}</span>
        </div>
        {editorial ? (
          <EditorialPage />
        ) : (
          <>
            {intro && <ReportSummary />}
            <section className={highlights ? "p-10 pb-4" : sectionPadding}>
              {highlights && <ReportHighlights />}
              {delivery && <DeliverySummary results={results} />}
              {authoredNext && delivery && (
                <section className="rounded-xl bg-[#f5ebdf] dark:bg-muted px-[19px] py-[17px] space-y-3 text-base">
                  <h2 className="text-base">Next steps</h2>
                  <p className="whitespace-pre-wrap wrap-anywhere">{authoredNext}</p>
                </section>
              )}
              <footer className={"flex gap-3 items-center justify-between " + (delivery ? "pb-8" : "border-t py-4")}>
                <small>
                  {delivery
                    ? "Cross-posts count once in the overall total and once toward each relevant goal."
                    : "Prepared for " + workspaceName}
                </small>
                {!delivery && <small className="mr-6">{highlights ? "2" : "1"} of 2</small>}
              </footer>
            </section>
          </>
        )}
      </article>
    </main>
  )
}
