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
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import type { OrganizationTeamDetails, OpensTo, TeamProject } from "../../../../../review/model.ts"
import { useDeleteTeamMutation } from "../../../../shared/api/reviewApi.ts"
import { useAttempt } from "../../../../shared/hooks/useAttempt.ts"
import { useDeleteTeamDialogStyles } from "./DeleteTeamDialog.styles.ts"

export interface DeleteTeamDialogProps {
  team: OrganizationTeamDetails
  onClose: () => void
}

export function DeleteTeamDialog({ team, onClose }: DeleteTeamDialogProps) {
  const { id, name, organization, projects } = team
  const classes = useDeleteTeamDialogStyles()
  const navigate = useNavigate()
  const attempt = useAttempt()
  const [deleteTeam, { isLoading }] = useDeleteTeamMutation()
  const [opensTo, setOpensTo] = useState<OpensTo>("admins")
  const alone = projects.filter(({ isOnlyHere }) => isOnlyHere)
  const labels: Record<OpensTo, string> = { admins: "Only admins", everyone: `Everyone at ${organization}` }

  const audiences: Record<OpensTo, string> = { admins: "only admins", everyone: `everyone at ${organization}` }

  const handleDelete = () =>
    attempt(async () => {
      await deleteTeam({ id, opensTo }).unwrap()
      await navigate({ to: "/team", search: { tab: "teams" } })
    })

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogSurface className={classes.surface}>
        <DialogBody>
          <DialogTitle>Delete {name}?</DialogTitle>
          <DialogContent className={classes.content}>
            {alone.length === 0 ? (
              "Its people and projects stay."
            ) : (
              <>
                <span>
                  After that, {audiences[opensTo]} can open {describeAlone(alone)}.
                </span>
                <Field label={alone.length === 1 ? "Who can open it then" : "Who can open them then"}>
                  <Dropdown
                    value={labels[opensTo]}
                    selectedOptions={[opensTo]}
                    onOptionSelect={(_, { optionValue }) =>
                      setOpensTo(optionValue === "everyone" ? "everyone" : "admins")
                    }
                  >
                    <Option value="admins">{labels.admins}</Option>
                    <Option value="everyone">{labels.everyone}</Option>
                  </Dropdown>
                </Field>
              </>
            )}
          </DialogContent>
          <DialogActions>
            <DialogTrigger disableButtonEnhancement>
              <Button>Cancel</Button>
            </DialogTrigger>
            <Button
              appearance="primary"
              className={classes.delete}
              disabledFocusable={isLoading}
              onClick={() => void handleDelete()}
            >
              Delete team
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}

function describeAlone(alone: readonly TeamProject[]): string {
  const [only] = alone

  return only && alone.length === 1 ? only.name : `${alone.length} of its projects`
}
