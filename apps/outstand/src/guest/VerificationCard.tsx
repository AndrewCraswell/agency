import { Button } from "@buildkitgg/shadcn/button"
import { Card, CardContent } from "@buildkitgg/shadcn/card"
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@buildkitgg/shadcn/input-otp"
import { useEffect, useRef, useState } from "react"
import { reviewMoment } from "../review/reviewState"
import { Disclosure } from "../ui/Disclosure"

type Props = {
  organizationName: string
  count: number
  expires?: number
  codeExpires?: number
  refresh?: () => void
  preview?: () => void
  exit?: () => void
  verify?: (code: string) => Promise<void>
}

export function VerificationCard({
  count,
  expires,
  codeExpires,
  refresh,
  organizationName,
  preview,
  exit,
  verify
}: Props) {
  const [value, enter] = useState("")
  const [busy, wait] = useState(false)
  const [message, show] = useState("")
  const [help, showHelp] = useState(false)
  const [expired, expire] = useState(() => codeExpires !== undefined && codeExpires <= Date.now())
  const input = useRef<HTMLInputElement>(null)
  const refreshButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (expired) {
      refreshButton.current?.focus()
    } else if (!preview) {
      input.current?.focus()
    }
  }, [preview, expired])

  useEffect(() => {
    if (!codeExpires || expired) {
      return
    }

    const timer = window.setTimeout(() => expire(true), Math.max(0, codeExpires - Date.now()))

    return () => window.clearTimeout(timer)
  }, [codeExpires, expired])

  async function submit() {
    if (preview) {
      preview()

      return
    }

    if (!verify || busy || expired || value.length !== 6) {
      return
    }

    wait(true)

    try {
      await verify(value)
    } catch (e) {
      show(e instanceof Error && !(e instanceof TypeError) ? e.message : "Check your connection and try again.")

      if (!(e instanceof TypeError)) {
        enter("")
      }

      requestAnimationFrame(() => input.current?.focus())
    } finally {
      wait(false)
    }
  }

  const action = busy ? "Verifying…" : "Verify code"

  return (
    <div className="grid min-h-[calc(100svh-106px)] justify-center content-start pt-14 max-sm:pt-4 pb-8 bg-muted">
      <Card className="w-[min(590px,92vw)] sm:min-h-[632px] py-10 motion-safe:animate-reveal">
        <CardContent className="px-5 sm:px-10">
          <form
            aria-busy={busy}
            className="grid gap-6"
            onSubmit={(e) => {
              e.preventDefault()
              void submit()
            }}
          >
            <h1 className="text-[26px] leading-9 font-bold">
              Review {count} {count === 1 ? "post" : "posts"}
            </h1>
            <p
              id="verification-instructions"
              className="text-[15px] text-muted-foreground mt-1 leading-5 wrap-anywhere"
            >
              {preview
                ? "Guests enter a six-digit code to open the posts you share. No account needed."
                : "Enter the six-digit code from " + organizationName + ". You don’t need an account."}
            </p>
            {expired ? (
              <div className="grid gap-4 p-5 bg-muted rounded-xl mt-6 wrap-anywhere motion-safe:animate-reveal">
                <h2 className="font-semibold">You need a new code</h2>
                <p id="verification-expired" className="text-muted-foreground leading-6">
                  Ask {organizationName} for another code. When it arrives, check this invitation again.
                </p>
                <Button ref={refreshButton} aria-describedby="verification-expired" type="button" onClick={refresh}>
                  Check for a new code
                </Button>
              </div>
            ) : (
              <>
                <InputOTP
                  ref={input}
                  aria-label="Verification code"
                  aria-invalid={!!message}
                  aria-describedby={message ? "verification-error" : "verification-instructions"}
                  containerClassName="sm:mt-[61px] mb-5 w-full"
                  maxLength={6}
                  pattern="[0-9]*"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={value}
                  onChange={(next) => {
                    enter(next)
                    show("")
                  }}
                  disabled={!!preview || busy}
                >
                  <InputOTPGroup className="grid grid-cols-6 w-full gap-2 sm:gap-3.5">
                    {Array.from({ length: 6 }, (_, i) => (
                      <InputOTPSlot
                        key={i}
                        index={i}
                        className="h-16 sm:h-20 w-full border rounded-lg shadow-none text-3xl font-semibold"
                      />
                    ))}
                  </InputOTPGroup>
                </InputOTP>
                <Button type="submit" className="h-[46px]" disabled={busy || (!preview && value.length !== 6)}>
                  {preview ? "Preview guest review" : action}
                </Button>
                {message && (
                  <p role="alert" id="verification-error" className="text-destructive">
                    {message}
                  </p>
                )}
                <Button
                  type="button"
                  variant="link"
                  aria-expanded={exit ? undefined : help}
                  onClick={exit ?? (() => showHelp(!help))}
                >
                  {exit ? "Exit preview" : "Need another code?"}
                </Button>
                <Disclosure open={help}>
                  <div className="grid gap-2 rounded-lg p-4 bg-muted text-sm">
                    <p>Ask {organizationName} for a new code. Each code works once and expires after 10 minutes.</p>
                    <Button variant="outline" type="button" onClick={refresh}>
                      Check for a new code
                    </Button>
                  </div>
                </Disclosure>
              </>
            )}
            <small className="text-center font-medium mt-6 sm:mt-14">
              {expires ? "This link expires " + reviewMoment(expires) + "." : "Private preview"}
            </small>
          </form>
        </CardContent>
      </Card>
      <p className="mt-[62px] max-sm:mt-7 text-center text-sm text-muted-foreground wrap-anywhere">
        Shared by {organizationName}
      </p>
    </div>
  )
}
