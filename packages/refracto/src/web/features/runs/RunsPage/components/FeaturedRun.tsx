import {
  Avatar,
  Body1,
  Button,
  Card,
  FluentProvider,
  mergeClasses,
  ProgressBar,
  Title3,
  webDarkTheme,
  webLightTheme
} from "@fluentui/react-components"
import { ArrowRight20Regular, BranchFork20Regular, Library20Regular } from "@fluentui/react-icons"
import { useId } from "react"
import { plural } from "../../../../../plural.ts"
import type { RunSummary } from "../../../../../review/model.ts"
import { useCoverLinkStyles } from "../../../../shared/components/CoverLink/CoverLink.styles.ts"
import { sheetsOf } from "../../../../shared/components/PictureSheet/PictureSheet.tsx"
import { PictureSpread } from "../../../../shared/components/PictureSpread/PictureSpread.tsx"
import { useAge } from "../../../../shared/hooks/useAge.ts"
import { useOpenReview } from "../../../../shared/hooks/useOpenReview.ts"
import { useFeaturedRunStyles } from "./FeaturedRun.styles.ts"
import { RunFact } from "./RunFact.tsx"

export interface FeaturedRunProps {
  run: RunSummary
}

/** Where each picture lies on the card, the clearest one on top. */
const PLACES = [
  { left: "80%", top: "54%", width: 320, height: 166, maxWidth: "36%", rotation: 0 },
  { left: "71%", top: "17%", width: 200, height: 104, maxWidth: "24%", rotation: -5 },
  { left: "93%", top: "20%", width: 210, height: 109, maxWidth: "24%", rotation: 5 },
  { left: "95%", top: "88%", width: 200, height: 104, maxWidth: "24%", rotation: -4 }
]

const FEWEST_WAITING = 3

/** The review to do first, led by its real pictures. */
export function FeaturedRun({ run }: FeaturedRunProps) {
  const classes = useFeaturedRunStyles()
  const cover = useCoverLinkStyles()
  const titleId = useId()
  const ageOf = useAge()
  const { changed, decided, waiting, link } = useOpenReview(run)
  const shown = waiting.length >= FEWEST_WAITING ? waiting : run.preview

  return (
    <FluentProvider theme={webDarkTheme} className={classes.provider}>
      <Card aria-label={run.title} focusMode="off" className={classes.card}>
        <div className={classes.words}>
          {run.author && (
            <span className={classes.author}>
              <Avatar name={run.author.name} size={24} color="colorful" aria-hidden />
              <Body1 wrap={false}>{run.author.name}</Body1>
              <Body1 className={classes.age}>{ageOf(run.startedAt)}</Body1>
            </span>
          )}
          <Title3 as="h3" id={titleId} className={classes.title}>
            {run.title}
          </Title3>
          <span className={classes.facts}>
            <RunFact icon={BranchFork20Regular}>{run.branch}</RunFact>
            <RunFact icon={Library20Regular}>{plural(run.storyCount, "story", "stories")}</RunFact>
          </span>
          <span className={classes.space} />
          {decided > 0 && (
            <span className={classes.progress}>
              <Body1>{plural(changed - decided, "screenshot")} left to review</Body1>
              <ProgressBar
                value={decided}
                max={changed}
                aria-hidden
                thickness="large"
                className={classes.track}
                bar={{ className: classes.bar }}
              />
            </span>
          )}
          <FluentProvider theme={webLightTheme} className={classes.provider}>
            <Button
              as="a"
              {...link}
              aria-describedby={titleId}
              size="large"
              icon={<ArrowRight20Regular />}
              iconPosition="after"
              className={mergeClasses(classes.action, cover.button)}
            >
              {decided > 0 ? "Continue review" : "Start review"}
            </Button>
          </FluentProvider>
        </div>
        <PictureSpread
          sheets={sheetsOf(shown)}
          places={PLACES}
          className={classes.pictures}
          sheetClassName={classes.sheet}
        />
      </Card>
    </FluentProvider>
  )
}
