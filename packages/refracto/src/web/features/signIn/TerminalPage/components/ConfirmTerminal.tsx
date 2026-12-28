import { Button, Skeleton, SkeletonItem, Spinner } from "@fluentui/react-components"
import { useTimeout } from "@mantine/hooks"
import { useNavigate } from "@tanstack/react-router"
import { parseAsStringLiteral, useQueryState } from "nuqs"
import { useEffect, useState } from "react"
import { TERMINAL_PAGE, type WaitingTerminal } from "../../../../../review/terminalSignIn.ts"
import { describeError } from "../../../../shared/api/describeError.ts"
import {
  useAnswerTerminalMutation,
  useGetAccountQuery,
  useGetSignInWaysQuery,
  type Account
} from "../../../../shared/api/signInApi.ts"
import { InlineMessage } from "../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { CurrentAccount } from "../../components/CurrentAccount.tsx"
import { FirstScene } from "../../components/FirstScene.tsx"
import { NotWorking } from "../../components/NotWorking.tsx"
import { SignInLayout } from "../../components/SignInLayout.tsx"
import { SignInWays } from "../../components/SignInWays.tsx"
import { SIGN_IN_PROBLEMS } from "../../signInProblems.ts"
import { keepCode } from "../keptCode.ts"
import { useTerminalPageStyles } from "../TerminalPage.styles.ts"
import { findProblem } from "../terminalProblem.ts"
import { TerminalCard } from "./TerminalCard.tsx"
import type { TerminalEnd } from "./TerminalEnded.tsx"

export interface ConfirmTerminalProps {
  code: string
  terminal: WaitingTerminal
  /** When the code stops working. */
  endsAt: number
  onEnd: (end: TerminalEnd | "signedIn") => void
}

/** Asks whether this is really someone's own terminal. Nothing happens without their click. */
export function ConfirmTerminal({ code, terminal, endsAt, onEnd }: ConfirmTerminalProps) {
  const { data: account, error: accountError, refetch: findAccount } = useGetAccountQuery()
  const isSignedOut = describeError(accountError).status === 401
  const { data: ways, error: waysError, refetch: findWays } = useGetSignInWaysQuery(undefined, { skip: !isSignedOut })
  const [problem] = useQueryState("problem", parseAsStringLiteral(["interrupted", "no-account"]))
  const [answer, { isLoading, originalArgs, error: answerError }] = useAnswerTerminalMutation()
  const [lifeMs] = useState(() => endsAt - Date.now())
  const navigate = useNavigate()

  // Someone who still has to sign in leaves this page, and comes back to it.
  useEffect(() => keepCode(code, endsAt), [code, endsAt])

  useTimeout(
    () => {
      // The server decides about an answer that is on its way.
      if (!isLoading) {
        onEnd("expired")
      }
    },
    lifeMs,
    { autoInvoke: true }
  )

  async function handleAnswer(isApproved: boolean) {
    const { error } = await answer({ code, isApproved })

    if (!error) {
      onEnd(isApproved ? "signedIn" : "canceled")

      return
    }

    const { reason } = findProblem(error)

    if (reason === "used" || reason === "stopped") {
      onEnd(reason)
    } else if (reason === "wrongCode") {
      onEnd("expired")
    } else if (describeError(error).status === 401) {
      await findAccount()
    }
  }

  if (isSignedOut ? waysError : accountError) {
    return <NotWorking onRetry={isSignedOut ? findWays : findAccount} />
  }

  if (isLoading && originalArgs?.isApproved) {
    return <SignInLayout icon={<Spinner size="large" aria-hidden />} title="Signing in…" scene={<FirstScene />} />
  }

  return (
    <SignInLayout
      title="Sign in to your terminal?"
      intro="Only if your terminal shows the same code."
      scene={<FirstScene />}
    >
      {isSignedOut && problem && <InlineMessage intent="error">{SIGN_IN_PROBLEMS[problem]}</InlineMessage>}
      {!isSignedOut && answerError && (
        <InlineMessage intent="error">Your terminal didn’t get your answer. Try again.</InlineMessage>
      )}
      <TerminalCard code={code} terminal={terminal} />
      {isSignedOut ? (
        <SignInWays
          ways={ways}
          page={TERMINAL_PAGE}
          onEmail={() => navigate({ to: "/sign-in", search: { by: "email", page: TERMINAL_PAGE } })}
        />
      ) : (
        <Answers account={account} isCanceling={isLoading} onAnswer={handleAnswer} />
      )}
    </SignInLayout>
  )
}

interface AnswersProps {
  /** Undefined while the server hasn't answered. */
  account: Account | undefined
  isCanceling: boolean
  onAnswer: (isApproved: boolean) => void
}

function Answers({ account, isCanceling, onAnswer }: AnswersProps) {
  const classes = useTerminalPageStyles()

  if (!account) {
    return (
      <Skeleton aria-label="Looking up your account" className={classes.buttons}>
        <SkeletonItem size={40} />
        <SkeletonItem size={40} />
      </Skeleton>
    )
  }

  return (
    <>
      <div className={classes.buttons}>
        <Button size="large" appearance="primary" disabledFocusable={isCanceling} onClick={() => onAnswer(true)}>
          Sign in
        </Button>
        <Button
          size="large"
          icon={isCanceling ? <Spinner size="tiny" aria-hidden /> : undefined}
          disabledFocusable={isCanceling}
          onClick={() => onAnswer(false)}
        >
          {isCanceling ? "Canceling…" : "Cancel"}
        </Button>
      </div>
      <CurrentAccount email={account.email} />
    </>
  )
}
