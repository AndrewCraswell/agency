import { Button } from "@buildkitgg/shadcn/button"
import { ChartNoAxesColumn } from "lucide-react"
import { useOrganization } from "../context"
import { totals } from "../domain/reports"
import { measurementPeriod, percent } from "../domain/reportSnapshot"
import { ReachDistribution } from "./ReachDistribution"

type MetricDefinitionsProps = { parent: string }

export function MetricDefinitions({ parent }: MetricDefinitionsProps) {
  const { queries, go, data, nameOf, draft } = useOrganization()
  const detail = parent === "09.04" || parent === "09.16"
  const rows = parent === "09.05" ? queries.results(undefined, "Instagram") : queries.analytics
  const { metrics, selected } = measurementPeriod(queries.posts, rows, data.preferences.analyticsMonth)
  const results = detail ? metrics.filter((m) => m.post === draft.id) : metrics
  const amounts = totals(results)
  const workspaceId = detail ? draft.workspaceId : data.selected

  return (
    <>
      <p className="text-muted-foreground border-b pt-1.5 pb-6 mb-1.5">
        {workspaceId ? nameOf(workspaceId) : "All workspaces"} / {selected ?? "All dates"}
      </p>
      <div className="rounded-2xl p-[22px] grid gap-4 bg-[#133930] text-white min-h-[304px]">
        <div>
          <h3 className="text-base font-medium">Combined reach</h3>
          <strong className="block text-[38px] font-semibold mt-1">{amounts.reach.toLocaleString()}</strong>
        </div>
        <ReachDistribution rows={results} inverse />
      </div>
      <div className="space-y-9 pt-1 [&_h3]:text-base [&_p]:mt-1.5 [&_p]:text-muted-foreground">
        <section>
          <h3>Can the same person count twice?</h3>
          <p>
            Yes. Each network measures its own audience. Someone who saw a post on Instagram and Facebook can count on
            both.
          </p>
        </section>
        <section>
          <h3>Why don’t the daily values add up?</h3>
          <p>
            The total includes reach for posts published in the selected period. The chart only shows the days with
            measurements in that period.
          </p>
        </section>
        <section>
          <h3>How is the engagement rate calculated?</h3>
          <p>
            Divide engagements by reach.
            {amounts.reach > 0 &&
              " For these results, " +
                amounts.engagements.toLocaleString() +
                " engagements divided by " +
                amounts.reach.toLocaleString() +
                " gives " +
                percent(amounts.engagements, amounts.reach) +
                "."}
          </p>
        </section>
        <section>
          <h3>What counts as a link click?</h3>
          <p>Networks count clicks on links in a post. A click doesn’t confirm that the page loaded.</p>
        </section>
      </div>
      <Button className="mt-auto self-end w-56 relative text-[13px]" onClick={() => go("09.03")}>
        <ChartNoAxesColumn className="absolute left-3" />
        Compare accounts
      </Button>
    </>
  )
}
