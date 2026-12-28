import { Button, Field, Spinner } from "@fluentui/react-components"
import { useState, type FormEvent } from "react"
import { describeError } from "../../../../shared/api/describeError.ts"
import { useLazyFindTerminalQuery } from "../../../../shared/api/signInApi.ts"
import { InlineMessage } from "../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { TERMINAL_CODE } from "../../code.ts"
import { CodeInput } from "../../components/CodeInput.tsx"
import { FirstScene } from "../../components/FirstScene.tsx"
import { SignInLayout } from "../../components/SignInLayout.tsx"
import { formatCountdown } from "../../formatCountdown.ts"
import { useCountdown } from "../../hooks/useCountdown.ts"
import { useTerminalPageStyles } from "../TerminalPage.styles.ts"
import { findProblem } from "../terminalProblem.ts"
import type { TerminalAnswer } from "./ConfirmTerminal.tsx"

export interface EnterTerminalCodeProps {
  /** Someone already tried too many codes. */
  waitSeconds?: number
  onFound: (code: string) => void
  onEnd: (answer: TerminalAnswer) => void
}

/** For a terminal without a browser. People open this page on another device, and type the code there. */
export function EnterTerminalCode({ waitSeconds, onFound, onEnd }: EnterTerminalCodeProps) {
  const classes = useTerminalPageStyles()
  const [find, { isFetching }] = useLazyFindTerminalQuery()
  const [code, setCode] = useState("")
  /** What is wrong with the code itself. */
  const [mistake, setMistake] = useState<string | null>(null)
  /** What went wrong on the way to the server. */
  const [failure, setFailure] = useState<string | null>(null)
  const pause = useCountdown(waitSeconds)
  const isHeldBack = pause.seconds > 0

  async function submit(entered: string) {
    setMistake(null)
    setFailure(null)

    try {
      await find(entered).unwrap()
      onFound(entered)
    } catch (error) {
      const { reason, waitSeconds: seconds } = findProblem(error)

      if (reason === "used" || reason === "stopped") {
        onEnd({ name: "ended", end: reason, isConnection: false })
      } else if (reason === "tooManyTries") {
        setCode("")
        pause.begin(seconds)
      } else if (reason === "wrongCode") {
        setMistake("This code isn’t right.")
      } else {
        setFailure(describeError(error).message)
      }
    }
  }

  function handleChange(next: string) {
    const isNew = next.length === TERMINAL_CODE.length && next !== code
    setCode(next)
    setMistake(null)
    setFailure(null)

    if (isNew) {
      void submit(next)
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()

    if (code.length < TERMINAL_CODE.length) {
      setMistake("Enter all eight letters.")
    } else if (!isFetching) {
      void submit(code)
    }
  }

  return (
    <SignInLayout title="Enter the code from your terminal" scene={<FirstScene />}>
      <form className={classes.form} onSubmit={handleSubmit}>
        {isHeldBack && <InlineMessage intent="warning">That was too many tries.</InlineMessage>}
        {failure && <InlineMessage intent="error">{failure}</InlineMessage>}
        <Field validationMessage={mistake}>
          {({ "aria-describedby": describedBy }) => (
            <CodeInput
              kind={TERMINAL_CODE}
              code={code}
              isWrong={mistake !== null && code.length === TERMINAL_CODE.length}
              isDisabled={isHeldBack}
              isReadOnly={isFetching}
              describedBy={describedBy}
              onChange={handleChange}
            />
          )}
        </Field>
        <Button
          type="submit"
          size="large"
          appearance="primary"
          icon={isFetching ? <Spinner size="tiny" aria-hidden /> : undefined}
          disabledFocusable={isFetching || isHeldBack}
        >
          {describeAction(isFetching, pause.seconds)}
        </Button>
      </form>
    </SignInLayout>
  )
}

function describeAction(isChecking: boolean, secondsLeft: number): string {
  if (secondsLeft > 0) {
    return `Try again in ${formatCountdown(secondsLeft)}`
  }

  return isChecking ? "Checking…" : "Continue"
}
