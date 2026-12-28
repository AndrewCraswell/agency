import { Body1Strong, Subtitle1 } from "@fluentui/react-components"
import type { ProjectSetup } from "../../../../../review/model.ts"
import { WORKFLOW_PATH } from "../../../../../review/workflowPath.ts"
import { joinLines, type WorkflowLine } from "../../../../../review/writeWorkflow.ts"
import { useSetupPageStyles } from "../SetupPage.styles.ts"
import { CodeFile } from "./CodeFile.tsx"
import { OpenPullRequest } from "./OpenPullRequest.tsx"
import { useWorkflowFileStyles } from "./WorkflowFile.styles.ts"

export interface WorkflowFileProps {
  setup: ProjectSetup
  lines: WorkflowLine[]
}

const TERMINAL_COMMAND = "npx @better-apps/refracto-cli init"

/** How many lines to show above a new job, so that people find its place. */
const LINES_BEFORE = 2

/** The file that starts the runs, and the ways to get it into the repository. */
export function WorkflowFile({ setup, lines }: WorkflowFileProps) {
  const pageClasses = useSetupPageStyles()
  const classes = useWorkflowFileStyles()
  const isNew = setup.workflowFile === null
  const job = lines.filter(({ isMarked }) => isMarked)
  const text = joinLines(isNew ? lines : job)
  const firstLine = isNew ? 0 : lines.findIndex(({ isMarked }) => isMarked) - LINES_BEFORE
  const title = isNew ? "Add this file to your repository" : "Add this job to your file"

  return (
    <section aria-label={title} className={pageClasses.column}>
      <Subtitle1 as="h2" className={pageClasses.columnTitle}>
        {title}
      </Subtitle1>
      <CodeFile
        name={WORKFLOW_PATH}
        lines={isNew ? lines : lines.slice(firstLine, firstLine + LINES_BEFORE + job.length)}
        firstLine={firstLine}
        copyText={text}
      />
      <OpenPullRequest setup={setup} lines={lines} text={text} />
      <div className={classes.terminal}>
        <Body1Strong as="h3" className={classes.terminalTitle}>
          Or in your terminal
        </Body1Strong>
        <CodeFile lines={[{ text: TERMINAL_COMMAND, isMarked: false }]} copyText={TERMINAL_COMMAND} />
      </div>
    </section>
  )
}
