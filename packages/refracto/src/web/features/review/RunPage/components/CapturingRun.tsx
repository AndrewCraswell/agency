import { Body1, ProgressBar, Spinner, Title3 } from "@fluentui/react-components"
import type { RunDetails } from "../../../../../review/model.ts"
import { CardGrid } from "../../../../shared/components/CardGrid/CardGrid.tsx"
import { Desk } from "../../../../shared/components/Desk/Desk.tsx"
import { PictureSheet } from "../../../../shared/components/PictureSheet/PictureSheet.tsx"
import { StorybookButton } from "../../../../shared/components/StorybookButton/StorybookButton.tsx"
import { formatNumber } from "../../../../shared/format.ts"
import { useCapturingRunStyles } from "./CapturingRun.styles.ts"
import { RunHeader } from "./RunHeader.tsx"

export interface CapturingRunProps {
  run: RunDetails
}

export function CapturingRun({ run }: CapturingRunProps) {
  const classes = useCapturingRunStyles()
  const { progress, storybook } = run

  return (
    <>
      <RunHeader run={run} />
      <div className={classes.content}>
        <div className={classes.heading}>
          <div className={classes.progress}>
            <Title3 as="h2" className={classes.title}>
              Taking pictures
            </Title3>
            {progress ? (
              <>
                <ProgressBar value={progress.done} max={progress.total} thickness="large" aria-label="Captured" />
                <Body1 className={classes.status}>
                  {formatNumber(progress.done)} of {formatNumber(progress.total)} stories
                  {progress.secondsLeft !== null && `, about ${progress.secondsLeft} seconds left`}
                </Body1>
              </>
            ) : (
              <ProgressBar thickness="large" aria-label="Captured" />
            )}
          </div>
          {storybook.state !== "missing" && <StorybookButton runId={run.id} />}
        </div>
        {progress && (
          <CardGrid minWidth={170}>
            {progress.pictures.map(({ id, kind, picture }) => (
              <div key={id} className={classes.card} style={{ opacity: picture ? 1 : 0.55 }}>
                <Desk kind={kind} height={116} isWaiting={!picture}>
                  {picture ? (
                    <PictureSheet picture={picture} width={130} height={84} />
                  ) : (
                    <Spinner size="tiny" aria-hidden />
                  )}
                </Desk>
              </div>
            ))}
          </CardGrid>
        )}
      </div>
    </>
  )
}
