import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Card } from "@buildkitgg/shadcn/card"
import { RefreshCw } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { Initials } from "../ui/Face"
import { ConnectionPage } from "./ConnectionPage"
import { PlatformIcon } from "./PlatformIcon"
import { ProviderSignIn } from "./ProviderSignIn"
import { accountType, expiryDate, type ConnectionRequest } from "./request"

type AccountChecklistProps = {
  simulation?: boolean
  preview?: boolean
  connecting?: string
  request: ConnectionRequest
  onPreview?: (platform: string) => void
  onRefresh?: () => void
  refreshing?: boolean
}

export function AccountChecklist({
  request,
  simulation = false,
  preview = false,
  connecting,
  onPreview,
  onRefresh,
  refreshing
}: AccountChecklistProps) {
  const { workspaceName, organizationName, sender, message, expiresAt } = request
  const [simulated, setSimulated] = useState<string[]>([])

  const rows = request.rows.map((row) =>
    simulated.includes(row.platform) ? { ...row, connected: true, name: workspaceName } : row
  )

  const [paused, setPaused] = useState(false)
  const [unconfirmed, setUnconfirmed] = useState("")
  const heading = useRef<HTMLHeadingElement>(null)
  const checklist = useRef<HTMLUListElement>(null)
  const initiated = useRef("")
  const [waiting, setWaiting] = useState<string[]>(connecting ? [connecting] : [])
  const count = rows.filter((row) => row.connected).length
  const complete = count > 0 && count === rows.length
  const later = paused && !complete
  useEffect(() => {
    if (complete && document.activeElement === document.body) {
      heading.current?.focus({ preventScroll: true })
    }
  }, [complete])
  useEffect(() => {
    if (!initiated.current || !rows.some((row) => row.platform === initiated.current && row.connected)) {
      return
    }

    initiated.current = ""

    if (document.activeElement !== document.body && !checklist.current?.contains(document.activeElement)) {
      return
    }

    const next = checklist.current?.querySelector("button")
    const target = next ?? heading.current
    target?.focus()
  }, [rows])
  const noun = rows.length === 1 ? "account" : "accounts"
  const agency = !organizationName || workspaceName === organizationName ? "Your team" : organizationName

  const summary =
    organizationName && sender && !message && sender !== organizationName ? sender + " at " + organizationName : agency

  const target = organizationName === workspaceName ? "" : " for " + workspaceName
  const multiple = count ? "Connect the rest later with this link. " : "Connect some now and the rest later. "
  const resume = rows.length === 1 ? "You can use this link again later. " : multiple

  const title = complete
    ? workspaceName + "’s " + noun + (rows.length === 1 ? " is" : " are") + " connected"
    : "Connect " + workspaceName + "’s " + noun

  const intro = complete
    ? agency + " can now schedule and publish posts" + target + ". You can close this page."
    : summary +
      " will schedule and publish posts" +
      target +
      ". You sign in on each platform’s own page, so your passwords stay with you."

  let done = intro

  if (simulation) {
    done = "Try connecting these accounts locally. No sign-in is required and nothing will be published."
  }

  if (complete && (simulation || preview)) {
    done = "This preview is complete. No real accounts were connected. You can close this page."
  }

  return (
    <ConnectionPage workspaceName={workspaceName} preview={preview || simulation}>
      <div className="grid gap-2 sm:gap-2.5">
        <h1
          ref={heading}
          tabIndex={-1}
          className="outline-none text-[22px] leading-[29px] sm:text-[29px] sm:leading-[39px] tracking-[-0.025em]"
          aria-live="polite"
        >
          {later ? "You can finish later" : title}
        </h1>
        <p className="text-[13px] leading-[19px] sm:text-[15px] sm:leading-[23px] sm:min-h-[46px] text-muted-foreground">
          {later
            ? "Use the same link to finish connecting " + workspaceName + "’s " + noun + ". You can close this page."
            : done}
        </p>
      </div>
      {message && (
        <aside className="flex gap-2.5 rounded-xl bg-muted p-3 sm:gap-3 sm:px-4 sm:py-3.5">
          <span
            className="[&_[data-slot=avatar-fallback]]:bg-background [&_[data-slot=avatar-fallback]]:text-[11px]"
            aria-hidden="true"
          >
            <Initials name={sender || organizationName} large />
          </span>
          <div className="grid gap-0.5 sm:gap-1 min-w-0">
            <p className="font-medium text-[13px] leading-[17px]">
              {sender && sender !== organizationName ? sender + ", " : ""}
              {organizationName}
            </p>
            <p className="whitespace-pre-wrap text-[13px] leading-5 sm:text-sm sm:leading-[21px]">{message}</p>
          </div>
        </aside>
      )}
      <section aria-labelledby="requested-accounts" className="grid gap-2 sm:gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="requested-accounts" className="text-[13px] leading-[17px] tracking-normal">
            Requested accounts
          </h2>
          <output className="text-xs text-muted-foreground">
            {count} of {rows.length} connected
          </output>
        </div>
        <Card className="gap-0 rounded-xl py-0 shadow-xs">
          <ul className="divide-y" ref={checklist}>
            {rows.map(({ platform, name, connected, url }) => {
              const pending = waiting.includes(platform) && !connected
              let detail = accountType(platform)

              if (connected && name) {
                detail = "Connected as " + name
              } else if (pending) {
                detail = "Waiting for " + platform + " sign-in"
              }

              return (
                <li
                  key={platform}
                  className="flex min-h-15 sm:min-h-17 items-center gap-2.5 px-3 py-2 sm:px-4 sm:gap-3.5"
                >
                  <PlatformIcon platform={platform} variant="checklist" />
                  <div className="grid min-w-0 grow gap-0.5">
                    <h3 className="text-[13px] sm:text-sm font-medium leading-[18px]">{platform}</h3>
                    <span className="text-xs text-muted-foreground">{detail}</span>
                    {unconfirmed === platform && !refreshing && !connected && !later && (
                      <p className="text-xs text-destructive" role="alert">
                        Couldn’t confirm the connection. Try again.
                      </p>
                    )}
                  </div>
                  {connected && (
                    <Badge variant="outline" className="rounded-full motion-safe:animate-reveal">
                      <span className="size-1.5 rounded-full bg-green-700 dark:bg-green-400" />
                      Connected
                    </Badge>
                  )}
                  {!connected && later && <Badge variant="outline">Pending</Badge>}
                  {!connected && !later && (
                    <ProviderSignIn
                      workspaceName={workspaceName}
                      platform={platform}
                      url={url}
                      waiting={pending}
                      preview={preview}
                      simulation={simulation}
                      onStart={(failed) => {
                        initiated.current = platform

                        if (simulation) {
                          setUnconfirmed(failed ? platform : "")
                          onRefresh?.()
                        } else if (preview) {
                          setSimulated([...simulated, platform])
                        } else if (onPreview) {
                          onPreview(platform)
                        } else {
                          setWaiting([...waiting.filter((name) => name !== platform), platform])
                        }
                      }}
                    />
                  )}
                </li>
              )
            })}
          </ul>
          {!rows.length && <p className="p-4">No accounts requested.</p>}
        </Card>
      </section>
      {!(simulation && complete) && (
        <div className="flex flex-col gap-5 sm:gap-4 sm:flex-row sm:items-center">
          <p className="grow text-xs sm:text-[13px] text-muted-foreground">
            {complete ? (
              "To disconnect an account later, remove Outstand in that platform’s settings."
            ) : (
              <>
                {!later && resume}
                {expiresAt ? "This link expires " + expiryDate(expiresAt) + "." : "Private preview."}
              </>
            )}
          </p>
          {!complete && (
            <div className="flex items-center gap-2">
              {onRefresh && waiting.some((name) => rows.some((row) => row.platform === name && !row.connected)) && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Refresh connections"
                  disabled={refreshing}
                  onClick={onRefresh}
                >
                  <RefreshCw className={refreshing ? "motion-safe:animate-spin" : ""} />
                </Button>
              )}
              <Button
                size="sm"
                className="grow max-sm:h-11 px-3 text-[13px]"
                variant={later ? "default" : "outline"}
                onClick={() => {
                  if (later) {
                    requestAnimationFrame(() => checklist.current?.querySelector("button")?.focus())
                  }

                  setPaused(!paused)
                }}
              >
                {later ? "Resume" : "Done for now"}
              </Button>
            </div>
          )}
        </div>
      )}
    </ConnectionPage>
  )
}
