import { Button, Field, Input, Link, Spinner } from "@fluentui/react-components"
import { useState, type FormEvent } from "react"
import { describeError, type RequestProblem } from "../../../../shared/api/describeError.ts"
import { useSendCodeMutation, useSignInWithCodeMutation } from "../../../../shared/api/signInApi.ts"
import { InlineMessage } from "../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { SignInLayout } from "../../components/SignInLayout.tsx"
import { SignInScene } from "../../components/SignInScene.tsx"
import { useEnterCodeStyles } from "./EnterCode.styles.ts"
import { EnterCode } from "./EnterCode.tsx"
import { MailBadge } from "./MailBadge.tsx"

export interface EmailSignInProps {
  /** Where someone gets to afterwards. */
  page: string
  onSignedIn: () => void
  onBack: () => void
}

/** Asks for an address, and then for the code that arrives there. */
export function EmailSignIn({ page, onSignedIn, onBack }: EmailSignInProps) {
  const classes = useEnterCodeStyles()
  const [email, setEmail] = useState("")
  const [isSent, setIsSent] = useState(false)
  const [problem, setProblem] = useState<RequestProblem | null>(null)
  const [sendCode, { isLoading }] = useSendCodeMutation()
  const [signIn] = useSignInWithCodeMutation()
  const address = email.trim()
  // Nothing is wrong with the address in the second case, but only another one will help.
  const isBadAddress = problem?.status === 400 || problem?.status === 403

  async function handleSend(event: FormEvent) {
    event.preventDefault()

    if (isLoading) {
      return
    }

    setProblem(null)

    try {
      await sendCode({ email: address, page }).unwrap()
      setIsSent(true)
    } catch (error) {
      setProblem(describeError(error))
    }
  }

  if (isSent) {
    return (
      <EnterCode
        title="Check your email"
        email={address}
        back={{ label: "Change", onClick: () => setIsSent(false) }}
        action={{ label: "Sign in", busyLabel: "Signing in…" }}
        onSubmit={async (code) => {
          await signIn({ email: address, code }).unwrap()
          onSignedIn()
        }}
        onSendAgain={() => sendCode({ email: address, page }).unwrap()}
        onTooLate={() => setIsSent(false)}
      />
    )
  }

  return (
    <SignInLayout
      title="Sign in with email"
      scene={
        <SignInScene>
          <MailBadge />
        </SignInScene>
      }
    >
      {/* The server says what is wrong with an address, in the app's own words. */}
      <form noValidate className={classes.form} onSubmit={handleSend}>
        {problem && !isBadAddress && (
          <InlineMessage intent={problem.status === 429 ? "warning" : "error"}>
            {problem.isAnswered ? problem.message : "The code wasn’t sent."}
          </InlineMessage>
        )}
        <Field label="Email address" validationMessage={isBadAddress ? problem.message : undefined}>
          <Input
            type="email"
            size="large"
            autoComplete="email"
            // oxlint-disable-next-line jsx-a11y/no-autofocus -- Someone just chose this way, which starts with the address.
            autoFocus
            readOnly={isLoading}
            value={email}
            onChange={(_, { value }) => setEmail(value)}
          />
        </Field>
        <Button
          type="submit"
          size="large"
          appearance="primary"
          icon={isLoading ? <Spinner size="tiny" aria-hidden /> : undefined}
          disabledFocusable={isLoading}
        >
          {describeAction(isLoading, problem !== null && !isBadAddress)}
        </Button>
      </form>
      <span>
        <Link as="button" onClick={onBack}>
          Other ways to sign in
        </Link>
      </span>
    </SignInLayout>
  )
}

function describeAction(isLoading: boolean, hasFailed: boolean): string {
  if (isLoading) {
    return "Sending…"
  }

  return hasFailed ? "Try again" : "Send code"
}
