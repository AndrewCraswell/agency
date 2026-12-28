import { Body1Strong, Button, Subtitle1 } from "@fluentui/react-components"
import { Open20Regular } from "@fluentui/react-icons"
import { useClipboard } from "@mantine/hooks"
import { useNavigate } from "@tanstack/react-router"
import type { ProjectSetup } from "../../../../../review/model.ts"
import { WORKFLOW_PATH } from "../../../../../review/workflowPath.ts"
import { joinLines, type WorkflowLine } from "../../../../../review/writeWorkflow.ts"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { useSetupPageStyles } from "../SetupPage.styles.ts"
import { isComplete, workflowEditorUrl } from "../SetupPage.utils.ts"
import { useSetupChoice } from "../useSetupChoice.ts"
import { CodeFile } from "./CodeFile.tsx"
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
  const clipboard = useClipboard()
  const navigate = useNavigate()
  const choice = useSetupChoice()
  const isNew = setup.workflowFile === null
  const job = lines.filter(({ isMarked }) => isMarked)
  const text = joinLines(isNew ? lines : job)
  const firstLine = isNew ? 0 : lines.findIndex(({ isMarked }) => isMarked) - LINES_BEFORE
  const title = isNew ? "Add this file to your repository" : "Add this job to your file"

  /** GitHub opens in its own tab. Here, the page starts to wait for the pull request. */
  function handleOpen() {
    clipboard.copy(text)
    void navigate({
      to: "/projects/setup/$projectId/first-run",
      params: { projectId: setup.id },
      search: true
    })
  }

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
      <div className={classes.actions}>
        <Button
          as="a"
          appearance="primary"
          icon={<Open20Regular />}
          href={workflowEditorUrl(setup, lines)}
          target="_blank"
          rel="noreferrer"
          disabled={!isComplete(choice)}
          onClick={handleOpen}
        >
          {isNew ? "Add on GitHub" : "Edit on GitHub"}
        </Button>
        <Quiet>
          {isNew
            ? "On GitHub, choose “Create a new branch and start a pull request”."
            : "This copies the job. Paste it on GitHub, and start a pull request."}
        </Quiet>
      </div>
      <div className={classes.terminal}>
        <Body1Strong as="h3" className={classes.terminalTitle}>
          Or in your terminal
        </Body1Strong>
        <CodeFile lines={[{ text: TERMINAL_COMMAND, isMarked: false }]} copyText={TERMINAL_COMMAND} />
      </div>
    </section>
  )
}
