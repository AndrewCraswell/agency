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
import type { ProjectSetup } from "../../../../../review/model.ts"
import { useDeleteProjectMutation } from "../../../../shared/api/reviewApi.ts"
import { useAttempt } from "../../../../shared/hooks/useAttempt.ts"
import { useDeleteProjectDialogStyles } from "./DeleteProjectDialog.styles.ts"

export interface DeleteProjectDialogProps {
  setup: Pick<ProjectSetup, "id" | "name" | "repository">
  onClose: () => void
}

export function DeleteProjectDialog({ setup: { id, name, repository }, onClose }: DeleteProjectDialogProps) {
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
          <DialogContent>Nothing changes in {repository}.</DialogContent>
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
