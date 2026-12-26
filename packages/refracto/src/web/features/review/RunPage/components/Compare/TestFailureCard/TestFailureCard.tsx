import {
  Button,
  Caption1Strong,
  Card,
  FluentProvider,
  mergeClasses,
  Subtitle2,
  Text,
  webDarkTheme
} from "@fluentui/react-components"
import type { TestDetails, TestResult } from "../../../../../../../review/model.ts"
import { StatusIcon } from "../../../../../../shared/components/StatusIcon/StatusIcon.tsx"
import { VsCodeLogo } from "../../../../../../shared/components/VsCodeLogo/VsCodeLogo.tsx"
import { useOpenStory } from "../../../../../../shared/hooks/useOpenStory.ts"
import { findFailedStep } from "../testResults.ts"
import { useTestFailureCardStyles } from "./TestFailureCard.styles.ts"

export interface TestFailureCardProps {
  message: NonNullable<TestResult["message"]>
  /** Null when Refracto only knows that the test failed. */
  details: TestDetails | null
}

/** Empty lines, but not the space that the first line of text starts with. */
const BLANK_START = /^(?:[ \t]*\n)+/

/** Why a test failed: what it expected, what it got, and where that is in the code. */
export function TestFailureCard({ message, details }: TestFailureCardProps) {
  const classes = useTestFailureCardStyles()
  const { openEditor } = useOpenStory()
  const step = details && findFailedStep(details.steps)
  const { error, expected = null, received = null, stack = [], file = null, line = null } = details?.failure ?? {}
  const [problem = "", ...rest] = message.details.split("\n")

  const values = [
    { label: "Expected", value: expected, className: classes.expected },
    { label: "Received", value: received, className: classes.received }
  ]

  return (
    <Card className={classes.card}>
      <div className={classes.header}>
        <StatusIcon status="failed" className={classes.icon} />
        <Subtitle2 as="h2" className={classes.title}>
          {step?.label ?? message.title}
        </Subtitle2>
        {file && (
          <Button
            appearance="transparent"
            size="small"
            icon={<VsCodeLogo />}
            className={classes.file}
            onClick={() => openEditor(file, line)}
          >
            {file.split("/").at(-1)}
            {line !== null && `:${line}`}
          </Button>
        )}
      </div>
      {(expected ?? received) !== null && (
        <dl className={classes.values}>
          {values.map(({ label, value, className }) => (
            <div key={label} className={mergeClasses(classes.value, className)}>
              <dt>
                <Caption1Strong>{label}</Caption1Strong>
              </dt>
              <dd className={classes.text}>
                <Text font="monospace">{value === "" ? "“”" : (value ?? "Nothing")}</Text>
              </dd>
            </div>
          ))}
        </dl>
      )}
      <FluentProvider theme={webDarkTheme} className={classes.log}>
        <span className={classes.problem}>
          {error && `${error}: `}
          {problem}
        </span>
        {stack.map((place, index) => (
          <span key={index} className={classes.place}>
            {place}
          </span>
        ))}
        {rest.length > 0 && <span className={classes.rest}>{rest.join("\n").replace(BLANK_START, "").trimEnd()}</span>}
      </FluentProvider>
    </Card>
  )
}
