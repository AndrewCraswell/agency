import { Button, buttonVariants } from "@buildkitgg/shadcn/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
  DialogFooter,
  DialogClose
} from "@buildkitgg/shadcn/dialog"
import { ExternalLink, LoaderCircle } from "lucide-react"
import { useState } from "react"
import { PlatformIcon } from "./PlatformIcon"
import { accountType } from "./request"

type ProviderSignInProps = {
  platform: string
  workspaceName: string
  url?: string
  onStart: (unconfirmed?: boolean) => void
  waiting: boolean
  simulation?: boolean
  preview?: boolean
}

export function ProviderSignIn({
  platform,
  workspaceName,
  url,
  onStart,
  waiting,
  preview,
  simulation
}: ProviderSignInProps) {
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const simulated = simulation && url?.startsWith("https://simulation.invalid/connect/")

  async function authorize() {
    if (saving || !simulated || !url) {
      return
    }

    setSaving(true)
    let confirmed = false

    try {
      const response = await fetch("/api/local/authorizations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "omit",
        referrerPolicy: "no-referrer",
        body: JSON.stringify({ step: url.split("/").at(-1) })
      })

      confirmed = response.ok
    } catch {
      // A lost response may still have consumed the grant. Recheck the portal before offering a retry.
    } finally {
      setSaving(false)
      setOpen(false)
    }

    onStart(!confirmed)
  }

  const provider = platform === "Google Business" ? "Google" : platform

  const target =
    platform === "Google Business"
      ? "the business location you manage for "
      : "the " + accountType(platform).toLowerCase() + " for "

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!saving) {
          setOpen(value)
        }
      }}
    >
      <DialogTrigger
        render={
          <Button
            size="sm"
            variant={waiting ? "outline" : "default"}
            className="text-[13px] px-3 sm:min-w-[76px] rounded-md"
            aria-label={(waiting ? "Resume sign-in for " : "Connect ") + platform}
          />
        }
      >
        {waiting && <LoaderCircle className="motion-safe:animate-spin size-3.5" aria-hidden="true" />}
        {waiting ? "Connecting" : "Connect"}
      </DialogTrigger>
      <DialogContent className="connection-surface sm:max-w-md max-h-[calc(100svh-2rem)] overflow-auto">
        <DialogHeader className="gap-3">
          <PlatformIcon platform={platform} />
          <DialogTitle className="text-xl font-semibold">
            {simulated || preview ? "Preview connection to " : "Sign in with "}
            {provider}
          </DialogTitle>
          <DialogDescription className="leading-relaxed wrap-anywhere">
            {preview || simulated
              ? "Preview connecting " +
                platform +
                " for " +
                workspaceName +
                ". No sign-in or account access is required."
              : "Choose " +
                target +
                workspaceName +
                ". Sign in with " +
                provider +
                " in the new tab, then return here to check your connection."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" disabled={saving} />}>Cancel</DialogClose>
          {simulated && (
            <Button disabled={saving} aria-busy={saving} onClick={authorize}>
              {saving && <LoaderCircle className="motion-safe:animate-spin" />}
              {saving ? "Connecting…" : "Preview connection"}
            </Button>
          )}
          {simulation && !simulated && <p role="alert">Refresh the portal to try this connection again.</p>}
          {!simulation && url && (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants()}
              onClick={() => {
                onStart()
                setOpen(false)
              }}
            >
              Continue to {provider} <ExternalLink aria-hidden="true" />
            </a>
          )}
          {!simulation && !url && (
            <Button
              onClick={() => {
                setOpen(false)
                onStart()
              }}
            >
              {preview ? "Preview connection" : "Open account request"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
