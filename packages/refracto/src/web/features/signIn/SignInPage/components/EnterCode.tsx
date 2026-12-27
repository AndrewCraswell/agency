import { Body1, Button, Field, Link, Spinner } from "@fluentui/react-components"
import { Open20Regular } from "@fluentui/react-icons"
import { useState, type FormEvent, type ReactNode } from "react"
import { describeError, type RequestProblem } from "../../../../shared/api/describeError.ts"
import { InlineMessage } from "../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { useCountdown } from "../../hooks/useCountdown.ts"
import { CODE_LENGTH } from "../code.ts"
import { formatCountdown } from "../SignInPage.utils.ts"
import { CodeInput } from "./CodeInput.tsx"
import { CodeLetter } from "./CodeLetter.tsx"
import { useEnterCodeStyles } from "./EnterCode.styles.ts"
import { SceneBadge, type SceneState } from "./SceneBadge.tsx"
import { SignInLayout } from "./SignInLayout.tsx"
import { SignInScene } from "./SignInScene.tsx"

export interface EnterCodeProps {
  title: string
  email: string
  /** Leads to another address or another way to sign in. */
  back: { label: string; onClick: () => void }
  action: { label: string; busyLabel: string }
  /** Rejects when the server doesn't take the code. */
  onSubmit: (code: string) => Promise<void>
  onSendAgain: () => Promise<void>
  /** Too much time has passed, so it starts from the first page. */
  onTooLate: () => void
}

const MAILBOXES = [
  { name: "Outlook", url: "https://outlook.office.com/mail/" },
  { name: "Gmail", url: "https://mail.google.com/" }
]

/** So that nobody asks for more codes than the server allows. */
const PAUSE_SECONDS = 30
const REFUSED_SECONDS = 60

type Status = "sending" | "sent" | "submitting" | "waiting"

/** What the server's answer means for the next step. */
const isWrongCode = (problem: RequestProblem | null) => problem?.status === 400
const needsNewCode = (problem: RequestProblem | null) => problem?.status === 410
const hasToWait = (problem: RequestProblem | null) => problem?.status === 429

export function EnterCode(props: EnterCodeProps) {
  const { title, email, back, action, onSubmit, onSendAgain, onTooLate } = props
  const classes = useEnterCodeStyles()
  const [code, setCode] = useState("")
  const [status, setStatus] = useState<Status>("waiting")
  const [problem, setProblem] = useState<RequestProblem | null>(null)
  const [isIncomplete, setIsIncomplete] = useState(false)
  /** Every code that is sent gets new boxes, and the first one gets the focus. */
  const [codesSent, setCodesSent] = useState(1)
  const pause = useCountdown()
  const isBusy = status === "sending" || status === "submitting"
  const isPaused = pause.seconds > 0
  const isRefused = isWrongCode(problem) || needsNewCode(problem)
  const isHeldBack = hasToWait(problem) && isPaused
  const refusal = isRefused ? problem?.message : undefined

  async function run(next: "sending" | "submitting", request: () => Promise<void>) {
    setStatus(next)
    setProblem(null)

    try {
      await request()

      return true
    } catch (error) {
      const found = describeError(error)

      if (found.status === 401) {
        onTooLate()
      } else {
        setProblem(found)
        setStatus("waiting")
      }

      if (hasToWait(found)) {
        pause.begin(REFUSED_SECONDS)
      }

      return false
    }
  }

  function submit(entered: string) {
    // After this, the page is left, so it stays busy.
    return run("submitting", () => onSubmit(entered))
  }

  async function sendAgain() {
    if (await run("sending", onSendAgain)) {
      setCode("")
      setCodesSent(codesSent + 1)
      setStatus("sent")
      pause.begin(PAUSE_SECONDS)
    }
  }

  function handleChange(next: string) {
    const isNew = next.length === CODE_LENGTH && next !== code
    setCode(next)
    setProblem(null)
    setIsIncomplete(false)

    if (isNew) {
      void submit(next)
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()

    if (code.length < CODE_LENGTH) {
      setIsIncomplete(true)
    } else if (!isBusy) {
      void submit(code)
    }
  }

  return (
    <SignInLayout
      title={title}
      intro={
        <>
          We sent a code to {email}{" "}
          <Link inline as="button" onClick={back.onClick}>
            {back.label}
          </Link>
        </>
      }
      scene={<SignInScene>{pickScene(status, problem)}</SignInScene>}
    >
      <form className={classes.form} onSubmit={handleSubmit}>
        {status === "sent" && !problem && <InlineMessage intent="success">New code sent.</InlineMessage>}
        {problem && !isRefused && (
          <InlineMessage intent={hasToWait(problem) ? "warning" : "error"}>{problem.message}</InlineMessage>
        )}
        <Field validationMessage={isIncomplete ? "Enter all six digits." : refusal}>
          {({ "aria-describedby": describedBy }) => (
            <CodeInput
              key={codesSent}
              code={code}
              isWrong={isRefused}
              isDisabled={isHeldBack}
              isReadOnly={isBusy}
              describedBy={describedBy}
              onChange={handleChange}
            />
          )}
        </Field>
        <div className={classes.buttons}>
          {needsNewCode(problem) ? (
            <Button size="large" appearance="primary" className={classes.main} onClick={sendAgain}>
              Send a new code
            </Button>
          ) : (
            <Button
              type="submit"
              size="large"
              appearance="primary"
              className={classes.main}
              icon={status === "submitting" ? <Spinner size="tiny" aria-hidden /> : undefined}
              disabledFocusable={isBusy || isHeldBack}
            >
              {describeAction(action, status, isHeldBack ? pause.seconds : 0)}
            </Button>
          )}
          {!problem &&
            MAILBOXES.map(({ name, url }) => (
              <Button key={name} as="a" href={url} target="_blank" rel="noreferrer" icon={<Open20Regular />}>
                Open {name}
              </Button>
            ))}
        </div>
      </form>
      {!needsNewCode(problem) && !isHeldBack && (
        <Body1 className={classes.again}>
          {isPaused ? (
            `Send a new code in ${formatCountdown(pause.seconds)}`
          ) : (
            <SendAgain isBusy={isBusy} onClick={sendAgain} />
          )}
        </Body1>
      )}
    </SignInLayout>
  )
}

function SendAgain({ isBusy, onClick }: { isBusy: boolean; onClick: () => void }) {
  return (
    <>
      No email?
      <Link as="button" disabledFocusable={isBusy} onClick={onClick}>
        Send a new code
      </Link>
    </>
  )
}

function describeAction({ label, busyLabel }: EnterCodeProps["action"], status: Status, secondsLeft: number): string {
  if (secondsLeft > 0) {
    return `Try again in ${formatCountdown(secondsLeft)}`
  }

  return status === "submitting" ? busyLabel : label
}

function pickScene(status: Status, problem: RequestProblem | null): ReactNode {
  const state = findState(status, problem)

  return state ? <SceneBadge state={state} /> : <CodeLetter />
}

function findState(status: Status, problem: RequestProblem | null): SceneState | null {
  if (status === "submitting") {
    return "working"
  }

  if (!problem) {
    return status === "sent" ? "sent" : null
  }

  if (isWrongCode(problem)) {
    return "wrong"
  }

  if (needsNewCode(problem)) {
    return "expired"
  }

  return hasToWait(problem) ? "waiting" : "problem"
}
