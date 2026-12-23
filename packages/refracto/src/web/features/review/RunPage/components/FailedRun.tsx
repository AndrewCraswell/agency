import { Body1, Button, Card, mergeClasses, Spinner, Title3 } from "@fluentui/react-components"
import { ArrowClockwise20Regular, DocumentText20Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import type { RunDetails } from "../../../../../review/model.ts"
import { remainingFeatures } from "../../../../../review/notImplemented.ts"
import { useRunAgainMutation } from "../../../../shared/api/reviewApi.ts"
import { StatusIcon } from "../../../../shared/components/StatusIcon/StatusIcon.tsx"
import { useAttempt } from "../../../../shared/hooks/useAttempt.ts"
import { useNotify } from "../../../../shared/hooks/useNotify.tsx"
import { useFailedRunStyles } from "./FailedRun.styles.ts"
import { RunHeader } from "./RunHeader.tsx"

export interface FailedRunProps {
  run: RunDetails
}

export function FailedRun({ run }: FailedRunProps) {
  const classes = useFailedRunStyles()
  const navigate = useNavigate()
  const attempt = useAttempt()
  const notify = useNotify()
  const [runAgain, { isLoading }] = useRunAgainMutation()

  const handleRunAgain = () =>
    attempt(async () => {
      const { runId } = await runAgain(run.id).unwrap()
      await navigate({ to: "/runs/$runId", params: { runId } })
    })

  return (
    <>
      <RunHeader
        run={run}
        actions={
          <Button
            appearance="primary"
            icon={isLoading ? <Spinner size="tiny" aria-hidden /> : <ArrowClockwise20Regular />}
            disabledFocusable={isLoading}
            onClick={handleRunAgain}
          >
            {isLoading ? "Starting" : "Run again"}
          </Button>
        }
      />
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
    </>
  )
}
