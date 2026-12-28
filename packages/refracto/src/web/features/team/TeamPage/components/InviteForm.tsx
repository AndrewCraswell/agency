import {
  Button,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger
} from "@fluentui/react-components"
import { union } from "es-toolkit"
import { useState, type FormEvent } from "react"
import { describeError } from "../../../../shared/api/describeError.ts"
import { useInvitePeopleMutation } from "../../../../shared/api/reviewApi.ts"
import { LoadError } from "../../../../shared/components/LoadError/LoadError.tsx"
import { useAttempt } from "../../../../shared/hooks/useAttempt.ts"
import { useNotify } from "../../../../shared/hooks/useNotify.tsx"
import { AccessFields, type Access } from "./AccessFields.tsx"
import { AccessSkeleton } from "./AccessSkeleton.tsx"
import { AddressField } from "./AddressField.tsx"
import { splitAddresses } from "./invitedAddresses.ts"
import { useInviteDialogStyles } from "./InviteDialog.styles.ts"
import { InviteUnavailable } from "./InviteUnavailable.tsx"
import { useInviteChoices } from "./useInviteChoices.ts"

export interface InviteFormProps {
  onSent: () => void
}

export function InviteForm({ onSent }: InviteFormProps) {
  const classes = useInviteDialogStyles()
  const attempt = useAttempt()
  const notify = useNotify()
  const [invitePeople, { isLoading }] = useInvitePeopleMutation()
  const [addresses, setAddresses] = useState<readonly string[]>([])
  const [text, setText] = useState("")
  const [wasTried, setWasTried] = useState(false)
  const [access, setAccess] = useState<Access>({ isMember: false, projectId: null, role: "reviewer", teamIds: [] })

  const typed = splitAddresses(text)
  const emails = union(addresses, typed.addresses)
  const choices = useInviteChoices(emails)
  const isComplete = emails.length > 0 && !typed.rest

  if (choices.failure && describeError(choices.failure.error).isNotImplemented) {
    return <InviteUnavailable />
  }

  // Without a project, there is nothing that a guest could open.
  const isGuest = choices.isReady && choices.isOutside && !access.isMember && choices.projects.length > 0
  const isProjectMissing = isGuest && !choices.projects.some(({ id }) => id === access.projectId)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setWasTried(true)

    if (!choices.isReady || !isComplete || choices.problem || isProjectMissing) {
      return
    }

    const { role, teamIds, projectId } = access

    const invitations = isGuest
      ? { emails, role: role === "admin" ? "reviewer" : role, teamIds: [], projectId }
      : { emails, role, teamIds, projectId: null }

    if (await attempt(() => invitePeople(invitations).unwrap())) {
      const [only] = emails
      onSent()
      notify(
        emails.length === 1 && only
          ? { title: "Invitation sent", body: only }
          : { title: `${emails.length} invitations sent` }
      )
    }
  }

  return (
    <DialogSurface className={classes.surface}>
      <form noValidate onSubmit={handleSubmit}>
        <DialogBody>
          <DialogTitle>Invite people</DialogTitle>
          <DialogContent className={classes.content}>
            <div className={classes.whole}>
              <AddressField
                addresses={addresses}
                text={text}
                problem={wasTried && !isComplete ? "Enter an email address" : choices.problem}
                onTextChange={setText}
                onChange={setAddresses}
              />
            </div>
            {choices.isReady && (
              <AccessFields
                {...choices}
                access={access}
                isGuest={isGuest}
                projectProblem={wasTried && isProjectMissing ? "Choose a project" : undefined}
                onChange={(change) => setAccess((before) => ({ ...before, ...change }))}
              />
            )}
            {!choices.isReady && (
              <div className={classes.whole}>
                {choices.failure ? (
                  <LoadError isSmall subject="The teams and projects" {...choices.failure} />
                ) : (
                  <AccessSkeleton />
                )}
              </div>
            )}
          </DialogContent>
          <DialogActions>
            <DialogTrigger disableButtonEnhancement>
              <Button>Cancel</Button>
            </DialogTrigger>
            <Button
              type="submit"
              appearance="primary"
              className={classes.send}
              disabledFocusable={isLoading || !choices.isReady}
            >
              {emails.length > 1 ? "Send invitations" : "Send invitation"}
            </Button>
          </DialogActions>
        </DialogBody>
      </form>
    </DialogSurface>
  )
}
