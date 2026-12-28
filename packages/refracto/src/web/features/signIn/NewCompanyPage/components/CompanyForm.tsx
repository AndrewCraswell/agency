import { Field, Input, Link } from "@fluentui/react-components"
import { useNavigate } from "@tanstack/react-router"
import { useState, type FormEvent } from "react"
import { LONGEST_COMPANY_NAME } from "../../../../../review/schemas.ts"
import { useCreateCompanyMutation } from "../../../../shared/api/reviewApi.ts"
import { CurrentAccount } from "../../components/CurrentAccount.tsx"
import { FirstScene } from "../../components/FirstScene.tsx"
import { SaveProblem } from "../../components/SaveProblem.tsx"
import { SignInLayout } from "../../components/SignInLayout.tsx"
import { useNewCompanyPageStyles } from "../NewCompanyPage.styles.ts"
import { ActionButton } from "./ActionButton.tsx"

export interface CompanyFormProps {
  /** Null where nobody has to sign in. */
  email: string | null
  /** Null when there is no company to join. */
  onJoinOther: (() => void) | null
}

export function CompanyForm({ email, onJoinOther }: CompanyFormProps) {
  const classes = useNewCompanyPageStyles()
  const navigate = useNavigate()
  const [name, setName] = useState("")
  const [isNameMissing, setIsNameMissing] = useState(false)
  const [createCompany, { error, isLoading, originalArgs: savedName }] = useCreateCompanyMutation()

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const company = name.trim()
    setIsNameMissing(company === "")

    if (isLoading || company === "") {
      return
    }

    const saved = await createCompany(company)

    if (!saved.error) {
      await navigate({ to: "/projects" })
    }
  }

  return (
    <SignInLayout title="Set up your company" intro="Your projects and your team belong to it." scene={<FirstScene />}>
      <form noValidate className={classes.form} onSubmit={handleSubmit}>
        <SaveProblem error={error}>{savedName} wasn’t saved.</SaveProblem>
        <Field label="Company or team name" validationMessage={isNameMissing ? "Enter a name." : undefined}>
          <Input
            size="large"
            autoComplete="organization"
            maxLength={LONGEST_COMPANY_NAME}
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
            Join a company instead
          </Link>
        </span>
      )}
      {email && <CurrentAccount email={email} />}
    </SignInLayout>
  )
}
