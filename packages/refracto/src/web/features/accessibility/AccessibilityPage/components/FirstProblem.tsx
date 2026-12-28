import {
  Body1,
  Button,
  Card,
  Divider,
  FluentProvider,
  Title2,
  webDarkTheme,
  webLightTheme
} from "@fluentui/react-components"
import { ArrowRight20Regular } from "@fluentui/react-icons"
import { useId } from "react"
import type { Problem } from "../../../../../review/model.ts"
import { useCoverLinkStyles } from "../../../../shared/components/CoverLink/CoverLink.styles.ts"
import { PictureSheet } from "../../../../shared/components/PictureSheet/PictureSheet.tsx"
import { usePageLink } from "../../../../shared/hooks/usePageLink.ts"
import { listComponents } from "../../describeIssues.ts"
import { ColorSample } from "./ColorSample.tsx"
import { useFirstProblemStyles } from "./FirstProblem.styles.ts"

export interface FirstProblemProps {
  problem: Problem
  /** The issues whose pictures lie on the card. */
  featuredIssueIds: readonly string[]
}

/** Where each picture lies on the card, the clearest one on top. */
const PLACES = [
  { left: "72%", top: "54%", width: 384, rotation: 0 },
  { left: "53%", top: "27%", width: 180, rotation: -6 },
  { left: "79%", top: "15%", width: 220, rotation: 4 },
  { left: "95%", top: "70%", width: 190, rotation: 5 }
]

const names = new Intl.ListFormat("en-GB", { type: "conjunction" })

/** The change that clears the most, with where it shows up. */
export function FirstProblem({ problem, featuredIssueIds }: FirstProblemProps) {
  const classes = useFirstProblemStyles()
  const cover = useCoverLinkStyles()
  const titleId = useId()
  const { id, title, colors, issues } = problem
  const pictures = featuredIssueIds.flatMap((issueId) => issues.filter((issue) => issue.id === issueId))

  const link = usePageLink({
    to: "/accessibility/$problemId",
    params: { problemId: id },
    search: { issue: issues[0]?.id }
  })

  return (
    <FluentProvider theme={webDarkTheme} className={classes.provider}>
      <Card focusMode="off" aria-label={title} className={classes.card}>
        <div className={classes.words}>
          <Title2 as="h3" id={titleId} className={classes.title}>
            {title}
          </Title2>
          <Body1 className={classes.text}>{describeReach(problem)}</Body1>
          <span className={classes.space} />
          <FluentProvider theme={webLightTheme} className={classes.provider}>
            <Button
              as="a"
              {...link}
              aria-describedby={titleId}
              size="large"
              icon={<ArrowRight20Regular />}
              iconPosition="after"
              className={cover.button}
            >
              {issues.some(({ fix }) => fix) ? "See the fix" : "See where it is"}
            </Button>
          </FluentProvider>
        </div>
        <div aria-hidden className={classes.pictures}>
          {pictures.slice(0, PLACES.length).map((issue, index) => {
            const { left, top, width, rotation } = PLACES[index]!

            return (
              <span
                key={issue.id}
                className={classes.place}
                style={{
                  left,
                  top,
                  transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
                  zIndex: PLACES.length - index
                }}
              >
                <PictureSheet picture={issue.picture} width={width} height={width} className={classes.sheet} />
              </span>
            )
          })}
          {colors && (
            <FluentProvider theme={webLightTheme} className={classes.colors}>
              <Card size="small" className={classes.colorCard}>
                <ColorSample {...colors.now} caption="Now" />
                <Divider vertical className={classes.divider} />
                <ColorSample {...colors.fixed} caption="Fixed" />
              </Card>
            </FluentProvider>
          )}
        </div>
      </Card>
    </FluentProvider>
  )
}

function describeReach(problem: Problem): string {
  if (!problem.isShared) {
    return problem.affects
  }

  return `${names.format(listComponents(problem))} share one ${problem.colors ? "color" : "cause"}, so one line fixes them all.`
}
