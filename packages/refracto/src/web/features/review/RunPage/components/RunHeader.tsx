import { Avatar, Body1, Tab, TabList } from "@fluentui/react-components"
import { useMediaQuery } from "@mantine/hooks"
import { useNavigate } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { plural } from "../../../../../plural.ts"
import type { RunDetails, RunSummary } from "../../../../../review/model.ts"
import { DetailHeader } from "../../../../shared/components/DetailHeader/DetailHeader.tsx"
import { OutcomeBadge } from "../../../../shared/components/OutcomeBadge/OutcomeBadge.tsx"
import { Reviewers } from "../../../../shared/components/Reviewers/Reviewers.tsx"
import { formatNumber, inSentence } from "../../../../shared/format.ts"
import { useAge } from "../../../../shared/hooks/useAge.ts"
import { useCommentsPanel } from "../../useCommentsPanel.ts"
import { CommentsButton } from "./Comments/CommentsButton.tsx"
import { useRunHeaderStyles } from "./RunHeader.styles.ts"
import { RunMenu } from "./RunMenu.tsx"

export interface RunHeaderProps {
  run: RunDetails | RunSummary
  /** Which of the run's two pages is open. Runs with nothing to decide have only one. */
  page?: "compare" | "overview"
  /** The change that the compare page opens with. */
  changeId?: string
  /** What is left to do for this person. */
  actions?: ReactNode
}

const NARROW_QUERY = "(max-width: 1240px)"

/**
 * The name of a run, who changed how much, its two pages, what people said about it, and who answered. Everything else
 * opens from one of those.
 */
export function RunHeader({ run, page, changeId, actions }: RunHeaderProps) {
  const classes = useRunHeaderStyles()
  const navigate = useNavigate()
  const ageOf = useAge()
  const { search } = useCommentsPanel()
  const isNarrow = useMediaQuery(NARROW_QUERY, false, { getInitialValueInEffect: false })
  const { author, startedAt } = run
  const params = { runId: run.id }
  const scope = describeScope(run)
  const facts = scope ?? inSentence(ageOf(startedAt))

  function handlePage(next: unknown) {
    void (next === "compare" && changeId
      ? navigate({ to: "/runs/$runId/$changeId", params: { ...params, changeId }, search })
      : navigate({ to: "/runs/$runId", params, search }))
  }

  return (
    <DetailHeader
      back={{ to: "/runs", label: "Runs" }}
      title={
        <div className={classes.name}>
          <RunMenu run={run} />
          <OutcomeBadge outcome={run.outcome} />
        </div>
      }
      facts={
        <div className={classes.facts}>
          {author && <Avatar aria-hidden name={author.name} size={20} color="colorful" />}
          <Body1 wrap={false} truncate>
            {describeAuthor(author?.name, scope !== null, facts)}
          </Body1>
        </div>
      }
      actions={
        page ? (
          <>
            <TabList
              aria-label="Page"
              selectedValue={page}
              className={classes.tabs}
              onTabSelect={(_, { value }) => handlePage(value)}
            >
              <Tab value="overview">Overview</Tab>
              <Tab value="compare" disabled={!changeId}>
                Compare
              </Tab>
            </TabList>
            <span className={classes.people}>
              <CommentsButton runId={run.id} />
              <Reviewers run={run} most={isNarrow ? 2 : 3} />
              {actions}
            </span>
          </>
        ) : (
          actions
        )
      }
    />
  )
}

/** Says how much the run changed, or null when it changed nothing. */
function describeScope({ counts: { changed, total }, unit }: RunSummary): string | null {
  if (changed === 0) {
    return null
  }

  const units = plural(total, unit, unit === "screenshot" ? "screenshots" : "stories")

  return `${formatNumber(changed)} of ${units}`
}

function describeAuthor(name: string | undefined, hasChanges: boolean, facts: string): string {
  if (!name) {
    return hasChanges ? `${facts} changed` : `Started ${facts}`
  }

  return hasChanges ? `${name} changed ${facts}` : `${name}, ${facts}`
}
