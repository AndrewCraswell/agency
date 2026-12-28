import {
  Button,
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
import { union } from "es-toolkit"
import { useState, type FormEvent } from "react"
import type { CompanyRole } from "../../../../../review/model.ts"
import { useInvitePeopleMutation } from "../../../../shared/api/reviewApi.ts"
import { TeamsField } from "../../../../shared/components/TeamsField/TeamsField.tsx"
import { useAttempt } from "../../../../shared/hooks/useAttempt.ts"
import { useNotify } from "../../../../shared/hooks/useNotify.tsx"
import { guestRoles, memberRoles } from "../../roles.ts"
import { AddressField } from "./AddressField.tsx"
import { isAddress, splitAddresses } from "./invitedAddresses.ts"
import { useInviteDialogStyles } from "./InviteDialog.styles.ts"
import { RoleChoice } from "./RoleChoice.tsx"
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
  const [role, setRole] = useState<CompanyRole>("reviewer")
  const [teamIds, setTeamIds] = useState<readonly string[]>([])
  const [isMember, setIsMember] = useState(false)
  const [projectId, setProjectId] = useState<string | null>(null)

  const typed = splitAddresses(text)
  const all = union(addresses, typed)
  const { company, teams, projects, isOutside, problem } = useInviteChoices(all.filter(isAddress))
  const isGuest = isOutside && !isMember
  const project = projects.find(({ id }) => id === projectId)
  const isComplete = all.length > 0 && all.every(isAddress) && (typed.length > 0 || !text.trim())
  const addressProblem = wasTried && !isComplete ? "Enter an email address" : problem
  const needsProject = isGuest && !project
  const memberLabel = `Same as everyone at ${company}`

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setWasTried(true)

    if (!isComplete || problem || needsProject) {
      return
    }

    const invitations = {
      emails: all,
      role: isGuest && role === "admin" ? "reviewer" : role,
      teamIds: isGuest ? [] : teamIds,
      projectId: isGuest && project ? project.id : null
    }

    if (await attempt(() => invitePeople(invitations).unwrap())) {
      const [only] = all
      onSent()
      notify(
        all.length === 1 && only
          ? { title: "Invitation sent", body: only }
          : { title: `${all.length} invitations sent` }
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
                problem={addressProblem}
                onTextChange={setText}
                onChange={setAddresses}
              />
            </div>
            {isOutside && (
              <Field label="Can open" className={isGuest ? undefined : classes.whole}>
                <Dropdown
                  className={classes.choice}
                  value={isMember ? memberLabel : "Only one project"}
                  selectedOptions={[isMember ? "member" : "guest"]}
                  onOptionSelect={(_, { optionValue }) => setIsMember(optionValue === "member")}
                >
                  <Option value="guest">Only one project</Option>
                  <Option value="member">{memberLabel}</Option>
                </Dropdown>
              </Field>
            )}
            {isGuest && (
              <Field label="Project" validationMessage={wasTried && needsProject ? "Choose a project" : undefined}>
                <Dropdown
                  className={classes.choice}
                  placeholder="Choose a project"
                  value={project?.name ?? ""}
                  selectedOptions={project ? [project.id] : []}
                  onOptionSelect={(_, { optionValue }) => setProjectId(optionValue ?? null)}
                >
                  {projects.map(({ id, name }) => (
                    <Option key={id} value={id}>
                      {name}
                    </Option>
                  ))}
                </Dropdown>
              </Field>
            )}
            <Field label="Role" className={isGuest || teams.length === 0 ? classes.whole : undefined}>
              <RoleChoice
                className={classes.choice}
                roles={isGuest ? guestRoles : memberRoles}
                role={isGuest && role === "admin" ? "reviewer" : role}
                onChange={setRole}
              />
            </Field>
            {!isGuest && teams.length > 0 && (
              <TeamsField teams={teams} chosen={teams.filter(({ id }) => teamIds.includes(id))} onChange={setTeamIds} />
            )}
          </DialogContent>
          <DialogActions>
            <DialogTrigger disableButtonEnhancement>
              <Button>Cancel</Button>
            </DialogTrigger>
            <Button type="submit" appearance="primary" className={classes.send} disabledFocusable={isLoading}>
              {all.length > 1 ? "Send invitations" : "Send invitation"}
            </Button>
          </DialogActions>
        </DialogBody>
      </form>
    </DialogSurface>
  )
}
