import {
  Avatar,
  Body1,
  Button,
  Card,
  FluentProvider,
  mergeClasses,
  ProgressBar,
  Title2,
  webDarkTheme,
  webLightTheme
} from "@fluentui/react-components"
import { ArrowRight20Regular } from "@fluentui/react-icons"
import { useId } from "react"
import type { RunSummary } from "../../../../../review/model.ts"
import { useCoverLinkStyles } from "../../../../shared/components/CoverLink/CoverLink.styles.ts"
import { sheetsOf } from "../../../../shared/components/PictureSheet/PictureSheet.tsx"
import { PictureSpread } from "../../../../shared/components/PictureSpread/PictureSpread.tsx"
import { useAge } from "../../../../shared/hooks/useAge.ts"
import { useOpenReview } from "../../../../shared/hooks/useOpenReview.ts"
import { useFeaturedRunStyles } from "./FeaturedRun.styles.ts"

export interface FeaturedRunProps {
  run: RunSummary
}

/** Where each picture lies on the card, the clearest one on top. */
const PLACES = [
  { left: "69%", top: "55%", width: 364, height: 189, rotation: 0 },
  { left: "55%", top: "21%", width: 230, height: 120, rotation: -5 },
  { left: "89%", top: "24%", width: 240, height: 125, rotation: 5 },
  { left: "94%", top: "84%", width: 214, height: 111, rotation: -4 }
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
          <Title2 as="h3" id={titleId} className={classes.title}>
            {run.title}
          </Title2>
          <span className={classes.space} />
          {decided > 0 && (
            <span className={classes.progress}>
              <Body1>{changed - decided} left to review</Body1>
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
