import { Button, Checkbox } from "@fluentui/react-components"
import { Checkmark20Regular } from "@fluentui/react-icons"
import { plural } from "../../../../../plural.ts"
import { ConfirmDialog } from "../../../../shared/components/ConfirmDialog/ConfirmDialog.tsx"
import { useApproveFirstStyles } from "./ApproveFirst.styles.ts"

export interface FirstChoices {
  acceptsFailures: boolean
  ignoresIssues: boolean
}

export interface ApproveFirstProps {
  /** With the choices as they are. */
  pictureCount: number
  /** The stories that failed, and whether none of them loaded. */
  failed: { count: number; haveNotLoaded: boolean }
  countsPictures?: boolean
  issueCount: number
  /** What is compared with the pictures from now on. */
  isForPullRequests: boolean
  choices: FirstChoices
  onChange: (choices: FirstChoices) => void
  onConfirm: () => void
}

/** Approves every picture at once. What is wrong from the start blocks nobody, unless someone wants that. */
export function ApproveFirst(props: ApproveFirstProps) {
  const { pictureCount, failed, issueCount, isForPullRequests, choices, onChange, onConfirm } = props
  const classes = useApproveFirstStyles()

  return (
    <ConfirmDialog
      title={`Approve ${plural(pictureCount, "picture")}?`}
      action="Approve"
      isDisabled={pictureCount === 0}
      trigger={
        <Button appearance="primary" icon={<Checkmark20Regular />}>
          Approve all
        </Button>
      }
      onConfirm={onConfirm}
    >
      From now on, every {isForPullRequests ? "pull request" : "run"} is compared with these.
      {(failed.count > 0 || issueCount > 0) && (
        <div className={classes.choices}>
          {failed.count > 0 && (
            <Checkbox
              label={`Don’t let the ${describeFailed(failed)} block anyone`}
              checked={choices.acceptsFailures}
              onChange={(_, { checked }) => onChange({ ...choices, acceptsFailures: checked === true })}
            />
          )}
          {issueCount > 0 && (
            <Checkbox
              label={
                props.countsPictures
                  ? `Ignore accessibility issues in ${plural(issueCount, "picture")}`
                  : `Don’t let the ${issueCount === 1 ? "accessibility issue" : `${issueCount} accessibility issues`} block anyone`
              }
              checked={choices.ignoresIssues}
              onChange={(_, { checked }) => onChange({ ...choices, ignoresIssues: checked === true })}
            />
          )}
        </div>
      )}
    </ConfirmDialog>
  )
}

function describeFailed({ count, haveNotLoaded }: ApproveFirstProps["failed"]): string {
  const who = count === 1 ? "one" : `${count}`

  if (haveNotLoaded) {
    return `${who} that didn’t load`
  }

  return `${who} that ${count === 1 ? "needs" : "need"} a fix`
}
