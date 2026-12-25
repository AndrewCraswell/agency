import { Button } from "@buildkitgg/shadcn/button"
import { Card, CardContent } from "@buildkitgg/shadcn/card"
import { Spinner } from "@buildkitgg/shadcn/spinner"
import { Link2Off, RefreshCw } from "lucide-react"
import { useEffect, useState } from "react"
import { guestInvitation, verifyGuest, type GuestDetails } from "../adapters/identity"
import { OrganizationApp } from "../OrganizationApp"
import { WorkspaceMark } from "../ui/Face"
import { VerificationCard } from "./VerificationCard"

const messages = {
  missing: ["Guest review", "Open the link from your invitation to review posts."],
  expired: [
    "This review has ended",
    "The link or session expired, or the team ended access. Ask the team for a new invitation."
  ],
  offline: ["Couldn’t open this review", "Check your connection and try again."]
}

export function GuestReview() {
  const [details, load] = useState<GuestDetails>()
  const [ready, open] = useState(false)
  const [issue, show] = useState<keyof typeof messages>()
  const [attempt, retry] = useState(0)

  function enter() {
    history.replaceState(history.state, "", "/guest?review")
    open(true)
  }

  function refresh() {
    show(undefined)
    load(undefined)
    retry((n) => n + 1)
  }

  useEffect(() => {
    const controller = new AbortController()

    async function loadInvitation() {
      if (!location.hash) {
        const query = new URLSearchParams(location.search)

        if (query.has("review")) {
          open(true)
        } else {
          show(query.has("expired") ? "expired" : "missing")
        }

        return
      }

      try {
        const invitation = await guestInvitation(location.hash.slice(1), controller.signal)

        if (controller.signal.aborted) {
          return
        }

        if (!invitation) {
          show("expired")
        } else if (invitation.resume) {
          enter()
        } else {
          load(invitation)
        }
      } catch {
        if (!controller.signal.aborted) {
          show("offline")
        }
      }
    }

    void loadInvitation()

    return () => controller.abort()
  }, [attempt])

  if (ready) {
    return <OrganizationApp id="07.08" />
  }

  if (!details) {
    return (
      <main className="grid place-content-center min-h-screen bg-muted p-6">
        {issue ? (
          <Card className="max-w-md motion-safe:animate-reveal">
            <CardContent className="grid gap-4 px-8 py-4 justify-items-start">
              <span className="grid place-items-center size-11 rounded-xl text-primary bg-secondary">
                {issue === "offline" ? <RefreshCw size={20} /> : <Link2Off size={20} />}
              </span>
              <h1 className="text-2xl font-semibold">{messages[issue][0]}</h1>
              <p className="text-muted-foreground text-[15px] leading-6">{messages[issue][1]}</p>
              {issue === "offline" && <Button onClick={refresh}>Try again</Button>}
            </CardContent>
          </Card>
        ) : (
          <output className="flex gap-3 items-center">
            <Spinner aria-hidden="true" className="motion-reduce:animate-none" />
            Opening your invitation…
          </output>
        )}
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-muted">
      <header className="flex items-center gap-3 h-[106px] px-5 sm:px-[42px]">
        <div className="[&>span]:size-[42px] [&_svg]:size-5">
          <WorkspaceMark mark={details.mark ?? undefined} name={details.workspaceName} large />
        </div>
        <h2 className="text-xl truncate">{details.workspaceName}</h2>
      </header>
      <VerificationCard
        {...details}
        refresh={refresh}
        verify={async (code) => {
          await verifyGuest(location.hash.slice(1), code)
          enter()
        }}
      />
    </main>
  )
}
