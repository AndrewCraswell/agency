import { Field, Input, Link } from "@fluentui/react-components"
import { useNavigate } from "@tanstack/react-router"
import { useState, type FormEvent } from "react"
import { LONGEST_ORGANIZATION_NAME } from "../../../../../review/schemas.ts"
import { useCreateOrganizationMutation } from "../../../../shared/api/reviewApi.ts"
import { CurrentAccount } from "../../components/CurrentAccount.tsx"
import { FirstScene } from "../../components/FirstScene.tsx"
import { SaveProblem } from "../../components/SaveProblem.tsx"
import { SignInLayout } from "../../components/SignInLayout.tsx"
import { useNewOrganizationPageStyles } from "../NewOrganizationPage.styles.ts"
import { ActionButton } from "./ActionButton.tsx"

export interface OrganizationFormProps {
  /** Null where nobody has to sign in. */
  email: string | null
  /** Null when there is no organization to join. */
  onJoinOther: (() => void) | null
}

export function OrganizationForm({ email, onJoinOther }: OrganizationFormProps) {
  const classes = useNewOrganizationPageStyles()
  const navigate = useNavigate()
  const [name, setName] = useState("")
  const [isNameMissing, setIsNameMissing] = useState(false)
  const [createOrganization, { error, isLoading, originalArgs: savedName }] = useCreateOrganizationMutation()

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const organization = name.trim()
    setIsNameMissing(organization === "")

    if (isLoading || organization === "") {
      return
    }

    const saved = await createOrganization(organization)

    if (!saved.error) {
      await navigate({ to: "/projects" })
    }
  }

  return (
    <SignInLayout
      title="Set up your organization"
      intro="Your projects and your team belong to it."
      scene={<FirstScene />}
    >
      <form noValidate className={classes.form} onSubmit={handleSubmit}>
        <SaveProblem error={error}>{savedName} wasn’t saved.</SaveProblem>
        <Field label="Organization or team name" validationMessage={isNameMissing ? "Enter a name." : undefined}>
          <Input
            size="large"
            autoComplete="organization"
            maxLength={LONGEST_ORGANIZATION_NAME}
            readOnly={isLoading}
            value={name}
            onChange={(_, { value }) => {
              setName(value)
              setIsNameMissing(false)
            }}
          />
        </Field>
        <div className={classes.buttons}>
          <ActionButton
            size="large"
            label="Continue"
            busyLabel="Saving…"
            isBusy={isLoading}
            hasFailed={error !== undefined}
          />
        </div>
      </form>
      {onJoinOther && (
        <span>
          <Link as="button" onClick={onJoinOther}>
            Join an organization instead
          </Link>
        </span>
      )}
      {email && <CurrentAccount email={email} />}
    </SignInLayout>
  )
}
