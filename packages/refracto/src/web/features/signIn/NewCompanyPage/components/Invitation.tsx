import { Button } from "@fluentui/react-components"
import { Hourglass24Regular, LockClosed48Regular, Mail48Regular } from "@fluentui/react-icons"
import { useDocumentTitle } from "@mantine/hooks"
import { useNavigate } from "@tanstack/react-router"
import { match } from "ts-pattern"
import type { CompanyInvitation } from "../../../../../review/model.ts"
import { useAcceptInvitationMutation } from "../../../../shared/api/reviewApi.ts"
import { CopyButton } from "../../../../shared/components/CopyButton/CopyButton.tsx"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { CANVAS } from "../../../../shared/surfaces.ts"
import { Brand } from "../../components/Brand.tsx"
import { SaveProblem, type SaveProblemProps } from "../../components/SaveProblem.tsx"
import { useOtherAccount } from "../../hooks/useOtherAccount.ts"
import { ActionButton } from "./ActionButton.tsx"
import { useInvitationStyles } from "./Invitation.styles.ts"

export interface InvitationProps {
  invitation: CompanyInvitation
  /** Null where nobody has to sign in. */
  email: string | null
}

type OpenInvitationProps = Extract<CompanyInvitation, { state: "open" }>

type WrongAccountProps = Pick<OpenInvitationProps, "company" | "project"> & Pick<InvitationProps, "email">

/** For someone who opened the link from a company. */
export function Invitation({ invitation, email }: InvitationProps) {
  const classes = useInvitationStyles()
  useDocumentTitle("Invitation - Refracto")

  return (
    <main className={classes.page} style={{ background: CANVAS }}>
      <Brand />
      {match(invitation)
        .with({ state: "open" }, (open) => <OpenInvitation {...open} />)
        .with({ state: "forSomeoneElse" }, (other) => <WrongAccount {...other} email={email} />)
        .with({ state: "expired" }, () => <ExpiredInvitation />)
        .exhaustive()}
    </main>
  )
}

function OpenInvitation({ id, company, project, invitedBy, role }: OpenInvitationProps) {
  const place = project ?? company
  const navigate = useNavigate()
  const [accept, { error, isLoading }] = useAcceptInvitationMutation()
  const openProjects = () => navigate({ to: "/projects" })

  async function handleJoin() {
    const accepted = await accept(id)

    if (!accepted.error) {
      await openProjects()
    }
  }

  return (
    <Placeholder
      isPageTitle
      icon={<Mail48Regular />}
      title={`${invitedBy} invited you to ${place}`}
      actions={
        <>
          <Problem error={error}>You didn’t join {place}.</Problem>
          <ActionButton
            label={`Join ${place}`}
            busyLabel="Joining…"
            isBusy={isLoading}
            hasFailed={error !== undefined}
            onClick={handleJoin}
          />
          {/* Someone without a company gets from there to the page that sets one up. */}
          <Button disabledFocusable={isLoading} onClick={openProjects}>
            Not now
          </Button>
        </>
      }
    >
      You’ll join as {role === "admin" ? "an" : "a"} {role}.
    </Placeholder>
  )
}

function WrongAccount({ company, project, email }: WrongAccountProps) {
  const { switchAccount, isSwitching, error } = useOtherAccount()

  return (
    <Placeholder
      isPageTitle
      icon={<LockClosed48Regular />}
      title={`This invitation isn’t for ${email ?? "this account"}`}
      actions={
        <>
          <Problem error={error}>You’re still signed in. Try again.</Problem>
          <ActionButton
            label="Use another account"
            busyLabel="Signing out…"
            isBusy={isSwitching}
            onClick={switchAccount}
          />
        </>
      }
    >
      {project ? (
        <>Sign in with the address that was invited to {project}.</>
      ) : (
        <>Sign in with your {company} address.</>
      )}
    </Placeholder>
  )
}

function ExpiredInvitation() {
  return (
    <Placeholder
      isPageTitle
      icon={<Hourglass24Regular />}
      title="This invitation has expired"
      actions={
        <CopyButton
          appearance="primary"
          label="Copy a message"
          text="My invitation to Refracto has expired. Could you send me a new one?"
        />
      }
    >
      An admin can send you a new one.
    </Placeholder>
  )
}

/** Stands right above the buttons, on a line of its own. */
function Problem(props: SaveProblemProps) {
  const classes = useInvitationStyles()

  return props.error ? (
    <div className={classes.problem}>
      <SaveProblem {...props} />
    </div>
  ) : null
}
