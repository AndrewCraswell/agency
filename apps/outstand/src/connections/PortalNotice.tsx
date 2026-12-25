import { Button } from "@buildkitgg/shadcn/button"
import { Card } from "@buildkitgg/shadcn/card"
import { Check, Link2Off, RefreshCw, Mail } from "lucide-react"
import { ConnectionPage } from "./ConnectionPage"
import type { ConnectionRequest } from "./request"

type PortalNoticeProps = {
  status: "loading" | "expired" | "requested" | "unavailable" | "error" | "renewalError"
  onRetry?: () => void
  onRenew?: () => void
  preview?: ConnectionRequest
  busy?: boolean
}

export function PortalNotice({ status, onRetry, onRenew, busy, preview }: PortalNoticeProps) {
  const requested = status === "requested"
  const error = status === "error"
  const closed = status === "unavailable"
  const Icon = requested ? Check : Link2Off

  if (status === "loading") {
    return (
      <ConnectionPage>
        <output className="flex items-center gap-2 text-muted-foreground">
          <RefreshCw size={16} className="motion-safe:animate-spin" />
          Checking your accounts…
        </output>
      </ConnectionPage>
    )
  }

  let title = closed ? "This link is no longer available" : "This link has expired"

  let description =
    "Your existing connections are safe. Ask your agency for a new link to finish connecting your accounts."

  if (error) {
    title = "Couldn’t load your accounts"
    description = "Check your connection and try again."
  } else if (requested) {
    title = "New link requested"
    description = "Your agency can see the request in Outstand. You can close this page."
  }

  if (preview && status === "expired") {
    const remaining = preview.rows.filter((row) => !row.connected).map((row) => row.platform)
    const missing = remaining.length ? " to finish connecting " + new Intl.ListFormat("en-US").format(remaining) : ""

    return (
      <ConnectionPage workspaceName={preview.workspaceName} preview>
        <Card className="p-6 sm:p-10 sm:mt-2 sm:min-h-[630px] gap-6 shadow-none">
          <h1 className="text-2xl">{title}</h1>
          <p className="text-muted-foreground">
            Your existing connections are safe. Ask {preview.organizationName} for a new link{missing}.
          </p>
          <div className="grid gap-7 sm:mt-12">
            {preview.rows
              .filter((row) => row.connected)
              .map((row) => (
                <div key={row.platform} className="flex gap-3 items-center">
                  <span className="size-10 grid place-items-center bg-secondary rounded-lg text-primary">
                    <Check size={18} />
                  </span>
                  <div>
                    <strong>{row.platform} connected</strong>
                    <p className="text-muted-foreground">{row.name ?? preview.workspaceName}</p>
                  </div>
                </div>
              ))}
          </div>
          <Button className="mt-auto sm:mb-20 relative" onClick={onRenew}>
            <Mail className="absolute left-3" /> Request a new link
          </Button>
        </Card>
      </ConnectionPage>
    )
  }

  return (
    <ConnectionPage>
      <div className="grid gap-3">
        <Icon className="size-7 text-primary" aria-hidden="true" />
        <h1 className="text-2xl sm:text-3xl" aria-live="polite">
          {title}
        </h1>
        <p className="text-[15px] leading-6 text-muted-foreground">{description}</p>
        {status === "renewalError" && <p role="alert">Couldn’t confirm your request. Please try again.</p>}
      </div>
      {!requested && !closed && (
        <Button className="justify-self-start" disabled={busy} onClick={error ? onRetry : onRenew}>
          {error ? <RefreshCw /> : <Mail />}
          {error ? "Try again" : "Request a new link"}
        </Button>
      )}
    </ConnectionPage>
  )
}
