import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger,
  Dropdown,
  Field,
  Option
} from "@fluentui/react-components"
import { Play20Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import { uniq } from "es-toolkit"
import { useState } from "react"
import type { RunSummary } from "../../../../../review/model.ts"
import { useStartRunMutation } from "../../../../shared/api/reviewApi.ts"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { useAttempt } from "../../../../shared/hooks/useAttempt.ts"
import { useStartRunDialogStyles } from "./StartRunDialog.styles.ts"

export interface StartRunDialogProps {
  /** The newest runs, whose branches people can pick. */
  runs: readonly RunSummary[]
  isPrimary?: boolean
}

const MOST_BRANCHES = 5

export function StartRunDialog({ runs, isPrimary = false }: StartRunDialogProps) {
  const classes = useStartRunDialogStyles()
  const navigate = useNavigate()
  const attempt = useAttempt()
  const [startRun] = useStartRunMutation()
  const mainBranch = runs.find(({ isOnMain }) => isOnMain)?.branch ?? "main"
  const [choice, setChoice] = useState<string>()
  const branch = choice ?? mainBranch
  const requested = runs.filter(({ pullRequest }) => pullRequest).map((run) => run.branch)
  const branches = [mainBranch, ...uniq(requested).slice(0, MOST_BRANCHES)]

  const handleStart = () =>
    attempt(async () => {
      const { runId } = await startRun({ branch }).unwrap()
      await navigate({ to: "/runs/$runId", params: { runId } })
    })

  return (
    <Dialog>
      <DialogTrigger disableButtonEnhancement>
        <Button appearance={isPrimary ? "primary" : "secondary"} icon={<Play20Regular />}>
          Start a run
        </Button>
      </DialogTrigger>
      <DialogSurface className={classes.surface}>
        <DialogBody>
          <DialogTitle>Start a run</DialogTitle>
          <DialogContent className={classes.content}>
            <Field label="Branch">
              <Dropdown
                value={branch}
                selectedOptions={[branch]}
                onOptionSelect={(_, { optionValue }) => setChoice(optionValue)}
              >
                {branches.map((name) => (
                  <Option key={name}>{name}</Option>
                ))}
              </Dropdown>
            </Field>
            <Quiet>Pull requests start a run on their own. This is for trying a branch by hand.</Quiet>
          </DialogContent>
          <DialogActions>
            <DialogTrigger disableButtonEnhancement>
              <Button>Cancel</Button>
            </DialogTrigger>
            <DialogTrigger disableButtonEnhancement>
              <Button appearance="primary" onClick={handleStart}>
                Start run
              </Button>
            </DialogTrigger>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}
