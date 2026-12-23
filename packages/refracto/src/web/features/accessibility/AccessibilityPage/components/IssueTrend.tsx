import { Caption1, Card, mergeClasses, Subtitle1, Tooltip } from "@fluentui/react-components"
import type { AccessibilityOverview } from "../../../../../review/model.ts"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { formatDate } from "../../../../shared/format.ts"
import { PLAIN_TINT } from "../../../../shared/surfaces.ts"
import { useIssueTrendStyles } from "./IssueTrend.styles.ts"
import { useSideCardStyles } from "./SideCard.styles.ts"

export interface IssueTrendProps {
  weeks: AccessibilityOverview["openByWeek"]
}

const month = new Intl.DateTimeFormat("en-GB", { month: "long" })

/** One column for each week. Pointing at one gives its number. */
export function IssueTrend({ weeks }: IssueTrendProps) {
  const side = useSideCardStyles()
  const classes = useIssueTrendStyles()
  const first = weeks[0]
  const last = weeks.at(-1)
  const highest = Math.max(1, ...weeks.map(({ count }) => count))

  if (!first || !last) {
    return null
  }

  const { title, text } = describeTrend(first, last)

  return (
    <Card className={side.card}>
      <div
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- An `img` can't contain the bars.
        role="img"
        data-custom="trend"
        aria-label={`Open issues by week: ${weeks.map(({ week, count }) => `${formatDate(week)}, ${count}`).join("; ")}`}
        className={classes.chart}
        style={{ background: PLAIN_TINT }}
      >
        <div className={classes.columns}>
          {weeks.map(({ week, count }) => (
            <Tooltip key={week} withArrow relationship="inaccessible" content={`${formatDate(week)}: ${count} open`}>
              <span className={classes.column}>
                <span
                  className={mergeClasses(classes.bar, week === last.week && classes.lastBar)}
                  style={{ height: `${(100 * count) / highest}%` }}
                />
              </span>
            </Tooltip>
          ))}
        </div>
        <span className={classes.axis}>
          <Caption1>{formatDate(first.week)}</Caption1>
          {last.week !== first.week && <Caption1>{formatDate(last.week)}</Caption1>}
        </span>
      </div>
      <div className={side.words}>
        <Subtitle1 as="h3" className={side.title}>
          {title}
        </Subtitle1>
        <Quiet>{text}</Quiet>
      </div>
    </Card>
  )
}

/** Leaves out how many are open now, because the page's header says that. */
function describeTrend(first: IssueTrendProps["weeks"][number], last: IssueTrendProps["weeks"][number]) {
  const since = month.format(new Date(first.week))
  const difference = last.count - first.count

  if (first.week === last.week) {
    return { title: "First week", text: "Later weeks appear here." }
  }

  if (first.count === 0 && last.count > 0) {
    return { title: "All new", text: `None were open in ${since}` }
  }

  if (difference === 0) {
    return { title: "No change", text: `in open issues since ${since}` }
  }

  return {
    title: `${Math.abs(difference)} ${difference < 0 ? "fewer" : "more"}`,
    text: `open issues than in ${since}`
  }
}
