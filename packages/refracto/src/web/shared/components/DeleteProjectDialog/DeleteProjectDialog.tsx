import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger
} from "@fluentui/react-components"
import { useNavigate } from "@tanstack/react-router"
import { useDeleteProjectMutation } from "../../api/reviewApi.ts"
import { useAttempt } from "../../hooks/useAttempt.ts"
import { useDeleteProjectDialogStyles } from "./DeleteProjectDialog.styles.ts"

export interface DeleteProjectDialogProps {
  project: { id: string; name: string; repository: string }
  /** There is more to lose than the project's name. */
  hasRuns?: boolean
  onClose: () => void
}

export function DeleteProjectDialog({ project, hasRuns = false, onClose }: DeleteProjectDialogProps) {
  const { id, name, repository } = project
  const classes = useDeleteProjectDialogStyles()
  const navigate = useNavigate()
  const attempt = useAttempt()
  const [deleteProject, { isLoading }] = useDeleteProjectMutation()

  const handleDelete = () =>
    attempt(async () => {
      await deleteProject(id).unwrap()
      await navigate({ to: "/projects" })
    })

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogSurface className={classes.surface}>
        <DialogBody>
          <DialogTitle>Delete {name}?</DialogTitle>
          <DialogContent>
            {hasRuns && "Its runs, pictures, and comments will be gone for everyone. "}
            Nothing changes in {repository}.
          </DialogContent>
          <DialogActions>
            <DialogTrigger disableButtonEnhancement>
              <Button>Cancel</Button>
            </DialogTrigger>
            <Button appearance="primary" disabledFocusable={isLoading} onClick={handleDelete}>
              Delete
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}
