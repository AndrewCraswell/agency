import { Body1, Button, Card, mergeClasses, Title3 } from "@fluentui/react-components"
import { DocumentText20Regular } from "@fluentui/react-icons"
import type { RunDetails } from "../../../../../review/model.ts"
import { remainingFeatures } from "../../../../../review/notImplemented.ts"
import { StatusIcon } from "../../../../shared/components/StatusIcon/StatusIcon.tsx"
import { useNotify } from "../../../../shared/hooks/useNotify.tsx"
import { useFailedRunStyles } from "./FailedRun.styles.ts"

export interface FailedRunProps {
  run: RunDetails
}

export function FailedRun({ run }: FailedRunProps) {
  const classes = useFailedRunStyles()
  const notify = useNotify()

  return (
    <div className={classes.content}>
      <div className={classes.heading}>
        <StatusIcon status="error" />
        <Title3 as="h2" className={classes.title}>
          {run.failure?.title ?? "This run didn’t finish"}
        </Title3>
      </div>
      {run.failure && (
        <>
          <Body1>{run.failure.explanation}</Body1>
          <Card appearance="filled-alternative" className={classes.log}>
            {run.failure.log.map(({ text, isError }) => (
              <span key={text} className={mergeClasses(classes.line, isError && classes.error)}>
                {text}
              </span>
            ))}
          </Card>
          <span>
            <Button
              icon={<DocumentText20Regular />}
              onClick={() => notify({ title: remainingFeatures.fullLog, intent: "info" })}
            >
              View full log
            </Button>
          </span>
        </>
      )}
    </div>
  )
}
