import { Button } from "@buildkitgg/shadcn/button"
import { Card } from "@buildkitgg/shadcn/card"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { ArrowLeft, Check, Send } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { z } from "zod"
import { invitationApi } from "../adapters/connections"
import { useOrganization } from "../context"
import { acceptedEmail, emailPreview, type EmailPreview } from "../domain/connections"
import { PortalNotice } from "./PortalNotice"

function MessageBody({ html }: { html: string }) {
  const observer = useRef<ResizeObserver | null>(null)

  useEffect(() => () => observer.current?.disconnect(), [])

  return (
    <iframe
      title="Invitation email"
      className="w-full border-none"
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      referrerPolicy="no-referrer"
      srcDoc={html}
      onLoad={(event) => {
        const frame = event.currentTarget
        const body = frame.contentDocument?.body

        if (body) {
          observer.current?.disconnect()
          observer.current = new ResizeObserver(() => {
            frame.height = String(Math.ceil(body.getBoundingClientRect().height) + 2)
          })
          observer.current.observe(body)
        }
      }}
    />
  )
}

export function InvitationPreview({ workspaceId }: { workspaceId: string }) {
  const { account, go } = useOrganization()
  const [preview, setPreview] = useState<EmailPreview>()
  const [edited, setEdited] = useState<string>()
  const recipient = edited ?? preview?.recipient ?? ""
  const confirmation = useRef<HTMLOutputElement>(null)
  const [error, setError] = useState("")
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState("")
  const [reload, refresh] = useState(0)
  const session = account.session
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const address = z.email().max(254).safeParse(recipient.trim())
  const invalid = !!recipient && !address.success
  useEffect(() => {
    if (sent) {
      confirmation.current?.focus()
    }
  }, [sent])

  useEffect(() => {
    const controller = new AbortController()
    const invite = new URLSearchParams(window.location.search).get("request") ?? undefined

    async function load() {
      try {
        const response = await invitationApi(
          { action: "preview", workspaceId, invite, timeZone },
          session,
          controller.signal
        )

        if (!controller.signal.aborted) {
          setPreview(emailPreview.parse(response))
        }
      } catch (reason) {
        if (!controller.signal.aborted) {
          setError(reason instanceof Error ? reason.message : "Couldn’t load the invitation.")
        }
      }
    }

    void load()

    return () => controller.abort()
  }, [workspaceId, session, reload, timeZone])

  function retry() {
    setError("")
    setPreview(undefined)
    refresh((n) => n + 1)
  }

  async function send() {
    if (!preview?.invite || preview.unavailable || !address.success || sending || sent) {
      return
    }

    setSending(true)
    setError("")

    try {
      const result = await invitationApi(
        {
          action: "send",
          workspaceId,
          invite: preview.invite,
          version: preview.version,
          recipient: address.data,
          timeZone
        },
        session
      )

      setSent(acceptedEmail.parse(result).recipient)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Couldn’t confirm the send.")
    } finally {
      setSending(false)
    }
  }

  if (!preview && !error) {
    return <PortalNotice status="loading" />
  }

  const action = preview?.sentAt ? "Send reminder" : "Send invitation"

  return (
    <main className="connection-surface min-h-svh bg-neutral-50 dark:bg-muted px-4 py-6 sm:py-10 text-foreground wrap-anywhere">
      <div data-motion="reveal" className="mx-auto grid grid-cols-1 gap-4 max-w-150">
        <h1 className="sr-only">Review invitation</h1>
        {preview && (
          <>
            <Card className="px-4 py-3.5">
              <dl className="grid grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-x-2 gap-y-1.5 text-xs">
                <dt className="text-muted-foreground">From</dt>
                <dd>{preview.from || "Sender not configured"}</dd>
                {preview.unavailable ? (
                  <>
                    <dt className="text-muted-foreground">To</dt>
                    <dd>{recipient || "No recipient"}</dd>
                  </>
                ) : (
                  <>
                    <dt>
                      <Label htmlFor="recipient" className="text-muted-foreground text-xs font-normal">
                        To
                      </Label>
                    </dt>
                    <dd>
                      <Input
                        type="email"
                        id="recipient"
                        value={recipient}
                        placeholder="Client email"
                        maxLength={254}
                        className="h-8 text-[13px]"
                        autoComplete="off"
                        disabled={sending || !!sent}
                        aria-invalid={invalid}
                        aria-describedby={invalid ? "recipient-error" : undefined}
                        onChange={(e) => setEdited(e.target.value)}
                      />
                      {invalid && (
                        <p id="recipient-error" className="mt-1 text-destructive" role="alert">
                          Enter a valid email address.
                        </p>
                      )}
                    </dd>
                  </>
                )}
                <dt className="text-muted-foreground">Subject</dt>
                <dd className="font-medium">{preview.subject}</dd>
              </dl>
            </Card>
            <MessageBody html={preview.html} />
            {preview.unavailable && (
              <output className="text-muted-foreground text-[13px]">{preview.unavailable}</output>
            )}
          </>
        )}
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        {sent && (
          <output
            ref={confirmation}
            tabIndex={-1}
            className="flex gap-2 items-center font-medium motion-safe:animate-reveal"
          >
            <Check className="text-primary" size={16} />
            {preview?.sentAt ? "Reminder sent to " : "Invitation sent to "}
            {sent}
          </output>
        )}
        <div className="flex justify-between gap-2 flex-wrap">
          <Button variant="outline" onClick={() => go("11.01")}>
            <ArrowLeft />
            Accounts
          </Button>
          {error ? (
            <Button onClick={retry}>Refresh preview</Button>
          ) : (
            !sent && (
              <Button
                disabled={!address.success || sending || !!preview?.unavailable || !preview?.invite}
                aria-busy={sending}
                onClick={send}
              >
                <Send />
                {sending ? "Sending…" : action}
              </Button>
            )
          )}
        </div>
      </div>
    </main>
  )
}
