import { Avatar, Body1, Tab, TabList } from "@fluentui/react-components"
import { BranchFork20Regular, Grid20Regular, ImageSplit20Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { plural } from "../../../../../plural.ts"
import type { RunSummary } from "../../../../../review/model.ts"
import { DetailHeader } from "../../../../shared/components/DetailHeader/DetailHeader.tsx"
import { OutcomeBadge } from "../../../../shared/components/OutcomeBadge/OutcomeBadge.tsx"
import { PullRequestLink } from "../../../../shared/components/PullRequestLink/PullRequestLink.tsx"
import { formatNumber } from "../../../../shared/format.ts"
import { useRunHeaderStyles } from "./RunHeader.styles.ts"
import { RunSwitcher } from "./RunSwitcher.tsx"

export interface RunHeaderProps {
  run: RunSummary
  /** Which of the run's two pages is open. Runs with nothing to decide have only one. */
  page?: "compare" | "overview"
  /** The change that the compare page opens with. */
  changeId?: string
  actions?: ReactNode
}

/** The name, status, and size of a run, in the same place on each of its pages. */
export function RunHeader({ run, page, changeId, actions }: RunHeaderProps) {
  const classes = useRunHeaderStyles()
  const navigate = useNavigate()
  const { author, branch, pullRequest } = run
  const params = { runId: run.id }

  function handlePage(next: unknown) {
    void (next === "compare" && changeId
      ? navigate({ to: "/runs/$runId/$changeId", params: { ...params, changeId } })
      : navigate({ to: "/runs/$runId", params }))
  }

  return (
    <DetailHeader
      back={{ to: "/runs", label: "Runs" }}
      title={
        <div className={classes.name}>
          <RunSwitcher run={run} />
          <OutcomeBadge outcome={run.outcome} />
        </div>
      }
      facts={
        <div className={classes.facts}>
          <Body1 wrap={false} className={classes.fact}>
            {describeScope(run)}
          </Body1>
          {author && (
            <span className={classes.author}>
              <Avatar name={author.name} size={20} color="colorful" aria-hidden />
              <Body1>{author.name}</Body1>
            </span>
          )}
          {pullRequest && (
            <Body1 wrap={false} className={classes.fact}>
              <PullRequestLink pullRequest={pullRequest} />
            </Body1>
          )}
          <span className={classes.branch}>
            <BranchFork20Regular className={classes.fact} />
            <Body1 wrap={false} truncate className={classes.branchName}>
              {branch}
            </Body1>
          </span>
        </div>
      }
      actions={
        <>
          {page && (
            <TabList
              aria-label="Page"
              selectedValue={page}
              className={classes.tabs}
              onTabSelect={(_, { value }) => handlePage(value)}
            >
              <Tab value="overview" icon={<Grid20Regular />}>
                Overview
              </Tab>
              <Tab value="compare" icon={<ImageSplit20Regular />} disabled={!changeId}>
                Compare
              </Tab>
            </TabList>
          )}
          {actions}
        </>
      }
    />
  )
}

function describeScope({ counts, unit }: RunSummary): string {
  const [one, many] = unit === "screenshot" ? ["screenshot", "screenshots"] : ["story", "stories"]

  return counts.changed > 0
    ? `${formatNumber(counts.changed)} of ${formatNumber(counts.total)} ${many} changed`
    : plural(counts.total, one, many)
}
