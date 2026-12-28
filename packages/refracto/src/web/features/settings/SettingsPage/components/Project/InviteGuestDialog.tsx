import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger,
  Field,
  Input
} from "@fluentui/react-components"
import { useState } from "react"
import type { OrganizationPeople, OrganizationRole, NamedPlace } from "../../../../../../review/model.ts"
import { describeError } from "../../../../../shared/api/describeError.ts"
import { useGetOrganizationQuery, useInvitePeopleMutation } from "../../../../../shared/api/reviewApi.ts"
import { LoadError } from "../../../../../shared/components/LoadError/LoadError.tsx"
import { useAttempt } from "../../../../../shared/hooks/useAttempt.ts"
import { useMe } from "../../../../../shared/hooks/useMe.ts"
import { useNotify } from "../../../../../shared/hooks/useNotify.tsx"
import { guestRoles } from "../../../../team/roles.ts"
import { listOwnDomains } from "../../../../team/TeamPage/components/invitedAddresses.ts"
import { InviteUnavailable } from "../../../../team/TeamPage/components/InviteUnavailable.tsx"
import { RoleChoice } from "../../../../team/TeamPage/components/RoleChoice.tsx"
import { useSettingsDialogStyles } from "../settingsDialog.styles.ts"
import { findGuestProblem } from "./guestProblem.ts"

export interface InviteGuestDialogProps {
  project: NamedPlace
  organization: OrganizationPeople
  onClose: () => void
}

/** Nobody can be invited before the organization's domains are there, because its own people would become guests. */
export function InviteGuestDialog({ project, organization, onClose }: InviteGuestDialogProps) {
  const classes = useSettingsDialogStyles()
  const attempt = useAttempt()
  const notify = useNotify()
  const { me } = useMe()
  const { data: details, error, isFetching, refetch } = useGetOrganizationQuery()
  const [invitePeople, { isLoading }] = useInvitePeopleMutation()
  const [text, setText] = useState("")
  const [role, setRole] = useState<OrganizationRole>("reviewer")
  const [problem, setProblem] = useState<string | null>(null)

  if (!details && error && describeError(error).isNotImplemented) {
    return (
      <Dialog open onOpenChange={onClose}>
        <InviteUnavailable />
      </Dialog>
    )
  }

  async function handleInvite() {
    if (!details) {
      return
    }

    const email = text.trim()
    const ownDomains = listOwnDomains(details.domains, me?.email)
    const found = findGuestProblem({ email, projectId: project.id, ownDomains, organization })
    setProblem(found)

    if (found) {
      return
    }

    if (await attempt(() => invitePeople({ emails: [email], role, teamIds: [], projectId: project.id }).unwrap())) {
      onClose()
      notify({ title: "Invitation sent", body: email })
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogSurface className={classes.surface}>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            void handleInvite()
          }}
        >
          <DialogBody>
            <DialogTitle>Invite a guest to {project.name}</DialogTitle>
            <DialogContent className={classes.fields}>
              <Field label="Email address" validationMessage={problem} validationState={problem ? "error" : "none"}>
                <Input
                  inputMode="email"
                  autoComplete="off"
                  value={text}
                  onChange={(_, { value }) => {
                    setText(value)
                    setProblem(null)
                  }}
                />
              </Field>
              <Field label="Role">
                <RoleChoice roles={guestRoles} role={role} onChange={setRole} />
              </Field>
              {!details && error && (
                <LoadError
                  isSmall
                  subject="The organization’s domains"
                  error={error}
                  isRetrying={isFetching}
                  onRetry={refetch}
                />
              )}
            </DialogContent>
            <DialogActions>
              <DialogTrigger disableButtonEnhancement>
                <Button>Cancel</Button>
              </DialogTrigger>
              <Button type="submit" appearance="primary" disabledFocusable={isLoading || !details}>
                Invite
              </Button>
            </DialogActions>
          </DialogBody>
        </form>
      </DialogSurface>
    </Dialog>
  )
}
