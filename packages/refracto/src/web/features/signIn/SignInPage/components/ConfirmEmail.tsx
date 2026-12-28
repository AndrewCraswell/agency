import { Spinner } from "@fluentui/react-components"
import type { ReactNode } from "react"
import { describeError } from "../../../../shared/api/describeError.ts"
import {
  useConfirmEmailMutation,
  useGetUnconfirmedEmailQuery,
  useSendConfirmationMutation
} from "../../../../shared/api/signInApi.ts"
import { NotWorking } from "../../components/NotWorking.tsx"
import { SignInLayout } from "../../components/SignInLayout.tsx"
import { SignInScene } from "../../components/SignInScene.tsx"
import { CodeLetter } from "./CodeLetter.tsx"
import { EnterCode } from "./EnterCode.tsx"

export interface ConfirmEmailProps {
  onSignedIn: () => void
  onBack: () => void
  /** The server no longer knows who wanted to sign in. */
  onTooLate: () => void
  /** The page for someone who comes back to an old address after that. */
  start: ReactNode
}

/** The last step for someone who comes from GitHub or Google for the first time. */
export function ConfirmEmail({ onSignedIn, onBack, onTooLate, start }: ConfirmEmailProps) {
  const { data, error, refetch } = useGetUnconfirmedEmailQuery()
  const [confirm] = useConfirmEmailMutation()
  const [sendConfirmation] = useSendConfirmationMutation()

  if (error) {
    return describeError(error).status === 401 ? start : <NotWorking onRetry={refetch} />
  }

  if (!data) {
    return (
      <SignInLayout
        title="Confirm your email"
        scene={
          <SignInScene>
            <CodeLetter />
          </SignInScene>
        }
      >
        <Spinner size="small" label="Looking up your address…" />
      </SignInLayout>
    )
  }

  return (
    <EnterCode
      title="Confirm your email"
      email={data.email}
      back={{ label: "Back", onClick: onBack }}
      action={{ label: "Confirm", busyLabel: "Confirming…" }}
      onSubmit={async (code) => {
        await confirm({ code }).unwrap()
        onSignedIn()
      }}
      onSendAgain={() => sendConfirmation().unwrap()}
      onTooLate={onTooLate}
    />
  )
}
