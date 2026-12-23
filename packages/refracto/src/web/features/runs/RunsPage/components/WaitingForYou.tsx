import { Button, Card, Subtitle1, tokens } from "@fluentui/react-components"
import { CheckmarkCircle48Regular, ChevronDown20Regular, ChevronUp20Regular } from "@fluentui/react-icons"
import { sortBy } from "es-toolkit"
import { parseAsStringLiteral, useQueryState } from "nuqs"
import type { RunSummary } from "../../../../../review/model.ts"
import { CardGrid } from "../../../../shared/components/CardGrid/CardGrid.tsx"
import { HeroGrid } from "../../../../shared/components/HeroGrid/HeroGrid.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { Section } from "../../../../shared/components/Section/Section.tsx"
import { formatNumber } from "../../../../shared/format.ts"
import { useMe } from "../../../../shared/hooks/useMe.ts"
import { FeaturedRun } from "./FeaturedRun.tsx"
import { useWaitingForYouStyles } from "./WaitingForYou.styles.ts"
import { WaitingRun } from "./WaitingRun.tsx"

export interface WaitingForYouProps {
  runs: readonly RunSummary[]
}

const MOST_SMALL_RUNS = 2
const NARROWEST_RUN = 360

/** The newest review leads. The quickest of the others come next to it, and the rest are one click away. */
export function WaitingForYou({ runs }: WaitingForYouProps) {
  const classes = useWaitingForYouStyles()
  const { isMe } = useMe()
  const [first, ...others] = runs.filter(({ outcome, reviewer }) => outcome === "review" && isMe(reviewer))
  const [showing, setShowing] = useQueryState("waiting", parseAsStringLiteral(["all"]))
  const quickestFirst = sortBy(others, [({ counts }) => counts.changed])
  const beside = quickestFirst.slice(0, MOST_SMALL_RUNS)
  const rest = quickestFirst.slice(MOST_SMALL_RUNS)
  const showsAll = showing === "all"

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
        rest.length > 0 && (
          <Button
            appearance="subtle"
            aria-expanded={showsAll}
            icon={showsAll ? <ChevronUp20Regular /> : <ChevronDown20Regular />}
            iconPosition="after"
            onClick={() => setShowing(showsAll ? null : "all")}
          >
            {showsAll ? "Show fewer" : `See all ${formatNumber(others.length + 1)}`}
          </Button>
        )
      }
    >
      <HeroGrid aside={beside.length > 0 && beside.map((run) => <WaitingRun key={run.id} run={run} />)}>
        <FeaturedRun run={first} />
      </HeroGrid>
      {showsAll && rest.length > 0 && (
        <div className={classes.rest}>
          <CardGrid minWidth={NARROWEST_RUN}>
            {rest.map((run) => (
              <WaitingRun key={run.id} run={run} />
            ))}
          </CardGrid>
        </div>
      )}
    </Section>
  )
}
