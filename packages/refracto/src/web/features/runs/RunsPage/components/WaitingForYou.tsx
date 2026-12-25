import { Button, Card, Subtitle1, tokens } from "@fluentui/react-components"
import { CheckmarkCircle48Regular } from "@fluentui/react-icons"
import { sortBy } from "es-toolkit"
import { parseAsStringLiteral, useQueryStates } from "nuqs"
import type { RunSummary } from "../../../../../review/model.ts"
import { CardGrid } from "../../../../shared/components/CardGrid/CardGrid.tsx"
import { HeroGrid } from "../../../../shared/components/HeroGrid/HeroGrid.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { Section } from "../../../../shared/components/Section/Section.tsx"
import { formatNumber } from "../../../../shared/format.ts"
import { useMe } from "../../../../shared/hooks/useMe.ts"
import { FeaturedRun } from "./FeaturedRun.tsx"
import { useWaitingForYouStyles } from "./WaitingForYou.styles.ts"
import { sortWaitingRuns, WAITING_ORDERS } from "./WaitingForYou.utils.ts"
import { WaitingOrderMenu } from "./WaitingOrderMenu.tsx"
import { WaitingRun } from "./WaitingRun.tsx"

export interface WaitingForYouProps {
  runs: readonly RunSummary[]
}

const MOST_SMALL_RUNS = 2
const NARROWEST_RUN = 380

/** The newest review leads, with the quickest of the others next to it. All of them together are one click away. */
export function WaitingForYou({ runs }: WaitingForYouProps) {
  const classes = useWaitingForYouStyles()
  const { isMe } = useMe()

  const [{ waiting: showing, order }, setView] = useQueryStates({
    waiting: parseAsStringLiteral(["all"]),
    order: parseAsStringLiteral(WAITING_ORDERS).withDefault("quickest")
  })

  const waiting = runs.filter(
    ({ outcome, reviewers }) =>
      outcome === "review" && reviewers.some(({ person, state }) => state === "waiting" && isMe(person))
  )

  const [first, ...others] = waiting
  const beside = sortBy(others, [({ counts }) => counts.changed]).slice(0, MOST_SMALL_RUNS)
  const hasMore = others.length > beside.length
  const showsAll = showing === "all" && hasMore

  if (!first) {
    return (
      <Card appearance="filled-alternative" className={classes.done}>
        <CheckmarkCircle48Regular color={tokens.colorStatusSuccessForeground1} />
        <span className={classes.words}>
          <Subtitle1>Nothing is waiting for you</Subtitle1>
          <Quiet>New reviews appear here.</Quiet>
        </span>
      </Card>
    )
  }

  return (
    <Section
      title="Waiting for you"
      action={
        hasMore && (
          <span className={classes.actions}>
            {showsAll && <WaitingOrderMenu order={order} onChange={(next) => setView({ order: next })} />}
            <Button
              appearance="subtle"
              aria-expanded={showsAll}
              onClick={() => setView({ waiting: showsAll ? null : "all", order: null })}
            >
              {showsAll ? "Show fewer" : `See all ${formatNumber(waiting.length)}`}
            </Button>
          </span>
        )
      }
    >
      {showsAll ? (
        <CardGrid minWidth={NARROWEST_RUN}>
          {sortWaitingRuns(waiting, order).map((run) => (
            <WaitingRun key={run.id} run={run} />
          ))}
        </CardGrid>
      ) : (
        <HeroGrid aside={beside.length > 0 && beside.map((run) => <WaitingRun key={run.id} run={run} />)}>
          <FeaturedRun run={first} />
        </HeroGrid>
      )}
    </Section>
  )
}
