import {
  Avatar,
  Body1,
  Button,
  Card,
  FluentProvider,
  ProgressBar,
  Title2,
  webDarkTheme,
  webLightTheme
} from "@fluentui/react-components"
import { ArrowRight20Regular } from "@fluentui/react-icons"
import type { RunSummary } from "../../../../../review/model.ts"
import { PictureSheet, sheetOf } from "../../../../shared/components/PictureSheet/PictureSheet.tsx"
import { useAge } from "../../../../shared/hooks/useAge.ts"
import { leadShot } from "../../../../shared/state/review.ts"
import { useFeaturedRunStyles } from "./FeaturedRun.styles.ts"
import { useOpenReview } from "./useOpenReview.ts"

export interface FeaturedRunProps {
  run: RunSummary
}

/** Where each picture lies on the card, the clearest one on top. */
const PLACES = [
  { left: "69%", top: "55%", width: 364, rotation: 0 },
  { left: "55%", top: "21%", width: 230, rotation: -5 },
  { left: "89%", top: "24%", width: 240, rotation: 5 },
  { left: "94%", top: "84%", width: 214, rotation: -4 }
]
const PICTURE_SHAPE = 0.52
const FEWEST_WAITING = 3

/** The review to do first, led by its real pictures. */
export function FeaturedRun({ run }: FeaturedRunProps) {
  const classes = useFeaturedRunStyles()
  const ageOf = useAge()
  const { counts, waiting, openRun, openNext } = useOpenReview(run)
  const shown = waiting.length >= FEWEST_WAITING ? waiting : run.preview

  return (
    <FluentProvider theme={webDarkTheme} className={classes.provider}>
      <Card aria-label={run.title} focusMode="off" className={classes.card} onClick={openRun}>
        <div className={classes.words}>
          {run.author && (
            <span className={classes.author}>
              <Avatar name={run.author.name} size={24} color="colorful" aria-hidden />
              <Body1 wrap={false}>{run.author.name}</Body1>
              <Body1 className={classes.age}>{ageOf(run.startedAt)}</Body1>
            </span>
          )}
          <Title2 as="h3" className={classes.title}>
            {run.title}
          </Title2>
          <span className={classes.space} />
          {counts.decided > 0 && (
            <span className={classes.progress}>
              <Body1>{counts.open} left to review</Body1>
              <ProgressBar
                value={counts.decided}
                max={counts.decided + counts.open}
                aria-hidden
                thickness="large"
                className={classes.track}
                bar={{ className: classes.bar }}
              />
            </span>
          )}
          <FluentProvider theme={webLightTheme} className={classes.provider}>
            <Button
              size="large"
              icon={<ArrowRight20Regular />}
              iconPosition="after"
              className={classes.action}
              onClick={(event) => {
                event.stopPropagation()
                void openNext()
              }}
            >
              {counts.decided > 0 ? "Continue review" : "Start review"}
            </Button>
          </FluentProvider>
        </div>
        <div aria-hidden className={classes.pictures}>
          {shown.slice(0, PLACES.length).map((change, index) => {
            const { left, top, width, rotation } = PLACES[index]!
            const shot = leadShot(change)
            const sheet = shot && sheetOf(shot)

            return (
              sheet && (
                <span
                  key={change.id}
                  className={classes.place}
                  style={{
                    left,
                    top,
                    transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
                    zIndex: PLACES.length - index
                  }}
                >
                  <PictureSheet {...sheet} width={width} height={width * PICTURE_SHAPE} className={classes.sheet} />
                </span>
              )
            )
          })}
        </div>
      </Card>
    </FluentProvider>
  )
}
