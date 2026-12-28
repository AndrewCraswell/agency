import { Button, RadioGroup } from "@fluentui/react-components"
import { People24Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { plural } from "../../../../../plural.ts"
import type { OpenCompany } from "../../../../../review/model.ts"
import { useJoinCompanyMutation } from "../../../../shared/api/reviewApi.ts"
import { ChoiceCard } from "../../../../shared/components/ChoiceCard/ChoiceCard.tsx"
import { ChoiceIcon } from "../../../../shared/components/ChoiceCard/ChoiceIcon.tsx"
import { CurrentAccount } from "../../components/CurrentAccount.tsx"
import { FirstScene } from "../../components/FirstScene.tsx"
import { SaveProblem } from "../../components/SaveProblem.tsx"
import { SignInLayout } from "../../components/SignInLayout.tsx"
import { useNewCompanyPageStyles } from "../NewCompanyPage.styles.ts"
import { ActionButton } from "./ActionButton.tsx"

export interface ChooseCompanyProps {
  companies: readonly OpenCompany[]
  /** Null where nobody has to sign in. */
  email: string | null
  onSetUpOther: () => void
}

/** For someone whose company is here already. A large one can be here more than once. */
export function ChooseCompany({ companies, email, onSetUpOther }: ChooseCompanyProps) {
  const classes = useNewCompanyPageStyles()
  const navigate = useNavigate()
  const [chosenId, setChosenId] = useState<string | null>(null)
  const [joinCompany, { error, isLoading, originalArgs: joinedId }] = useJoinCompanyMutation()
  const chosen = companies.find(({ id }) => id === chosenId) ?? companies[0]
  const refused = companies.find(({ id }) => id === joinedId)

  async function handleJoin() {
    if (!chosen || isLoading) {
      return
    }

    const joined = await joinCompany(chosen.id)

    if (!joined.error) {
      await navigate({ to: "/projects" })
    }
  }

  return (
    <SignInLayout title="Where do you work?" scene={<FirstScene />}>
      <SaveProblem error={error}>You didn’t join {refused?.name}.</SaveProblem>
      <RadioGroup
        aria-label="Company"
        className={classes.choices}
        disabled={isLoading}
        value={chosen?.id ?? ""}
        onChange={(_, { value }) => setChosenId(value)}
      >
        {companies.map(({ id, name, peopleCount }) => (
          <ChoiceCard
            key={id}
            value={id}
            isChosen={id === chosen?.id}
            icon={
              <ChoiceIcon>
                <People24Regular />
              </ChoiceIcon>
            }
            title={name}
            text={plural(peopleCount, "person", "people")}
          />
        ))}
      </RadioGroup>
      <div className={classes.buttons}>
        <ActionButton
          label="Join"
          busyLabel="Joining…"
          isBusy={isLoading}
          hasFailed={error !== undefined}
          onClick={handleJoin}
        />
        <Button disabledFocusable={isLoading} onClick={onSetUpOther}>
          Set up another company
        </Button>
      </div>
      {email && <CurrentAccount email={email} />}
    </SignInLayout>
  )
}
