import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { NativeSelect, NativeSelectOption } from "@buildkitgg/shadcn/native-select"
import { Link, Check, ExternalLink, History, ChevronDown } from "lucide-react"
import { useEffect, useEffectEvent, useState } from "react"
import { z } from "zod"
import { reportAccess } from "../adapters/sharing"
import type { LinkState } from "../domain/clientCopy"
import { canManage } from "../domain/identity"
import { useReportContext } from "./useReportContext"

type LinkAccessProps = { historyOnly?: boolean; recipient?: string; copies?: number }

export function LinkAccess({ historyOnly = false, recipient, copies }: LinkAccessProps) {
  const { account, report, version, status } = useReportContext()

  const [invited, restrict] = useState(!account.demo)
  const [viewer, setViewer] = useState(report.recipient.includes(",") ? "" : report.recipient)
  const destination = (recipient ?? viewer).trim()
  const valid = z.email().max(250).safeParse(destination).success
  const [result, setResult] = useState<LinkState>()
  const [error, setError] = useState("")
  const [action, setAction] = useState<"create" | "revoke" | "status">()
  const busy = !!action
  const [copied, setCopied] = useState(false)
  const canShare = canManage(account.session)
  const id = report.id

  function request(action: "status" | "create" | "revoke", signal?: AbortSignal) {
    return reportAccess(
      account,
      { action, report: id, revision: version, recipient: action === "create" && invited ? destination : null },
      signal
    )
  }

  const load = useEffectEvent((signal: AbortSignal) => request("status", signal))

  useEffect(() => {
    if (!canShare) {
      return
    }

    const controller = new AbortController()
    void load(controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) {
          setResult(value)
          setError("")
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError("Couldn’t load link access. Try again.")
        }
      })

    return () => controller.abort()
  }, [id, canShare, copies])

  async function act(intent: "create" | "revoke" | "status") {
    setAction(intent)
    setCopied(false)
    setError("")

    try {
      const actionNeeded = intent === "create" && result?.url ? "status" : intent
      const value = await request(actionNeeded)

      if (actionNeeded === "status" && intent === "create" && !value.url) {
        setError("This link has expired or was revoked. Create a new link to share the report.")
      }

      setResult(value)

      if (value.url && intent === "create") {
        try {
          await navigator.clipboard.writeText(value.url)
          setCopied(true)
        } catch {
          setError("Select and copy the link below.")
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Try again.")
    } finally {
      setAction(undefined)
    }
  }

  if (!canShare) {
    return <p>Ask an admin to manage report links.</p>
  }

  const active = result?.url
  const copyLabel = copied ? "Link copied" : "Copy private link"
  const restricted = active ? !!result.restrictedTo : invited

  return (
    <section className="grid gap-5 min-w-0 [@media(max-height:850px)]:gap-3" aria-label="Link access">
      {!historyOnly && (
        <>
          <div className="flex items-center justify-between gap-2">
            <strong>Link access</strong>
            {active && !restricted && (
              <a
                className="inline-flex gap-2 items-center text-primary text-sm hover:underline"
                href={active}
                target="_blank"
                rel="noreferrer"
              >
                View copy <ExternalLink size={14} />
              </a>
            )}
          </div>
          <div className="grid min-w-0 gap-2 text-sm [&_[data-slot=native-select-wrapper]]:w-full [&_select]:w-full">
            <NativeSelect
              aria-label="Link access"
              value={restricted ? "recipient" : "anyone"}
              disabled={!!active || busy || account.demo}
              onChange={(e) => restrict(e.target.value === "recipient")}
            >
              <NativeSelectOption value="recipient">Invited recipient only</NativeSelectOption>
              <NativeSelectOption value="anyone">Anyone with the link</NativeSelectOption>
            </NativeSelect>
            {restricted && !active && recipient === undefined && (
              <Input
                type="email"
                aria-label="Invited reviewer email"
                placeholder="Reviewer email"
                maxLength={250}
                value={viewer}
                onChange={(e) => setViewer(e.target.value)}
              />
            )}
            <small className="text-muted-foreground wrap-anywhere">
              {result?.restrictedTo && "Only " + result.restrictedTo + " can open this copy. "}
              {restricted && !active && !valid && "Enter a client reviewer’s email above. "}
              {active && result.expires
                ? "Expires " + new Date(result.expires).toLocaleDateString() + "."
                : "Read-only access lasts 30 days."}
            </small>
          </div>
          {active && error && (
            <Input aria-label="Private report link" readOnly value={active} onFocus={(e) => e.target.select()} />
          )}
          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              variant="outline"
              className="grow"
              disabled={!result || busy || status !== "Saved" || (!active && invited && !valid)}
              onClick={() => act("create")}
            >
              {copied ? <Check /> : <Link />}
              {action === "create" ? "Copying…" : copyLabel}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={!active || busy}
              className="grow"
              onClick={() => act("revoke")}
            >
              {action === "revoke" ? "Revoking…" : "Revoke access"}
            </Button>
          </div>
        </>
      )}
      {!result && !error && (
        <output className="text-sm text-muted-foreground">
          {historyOnly ? "Loading delivery history…" : "Checking link access…"}
        </output>
      )}
      {error && (
        <p role="alert">
          {error}{" "}
          {!result && (
            <Button variant="link" type="button" onClick={() => act("status")}>
              Retry
            </Button>
          )}
        </p>
      )}
      {result && (!!result.history.length || historyOnly) && (
        <details className="group text-sm">
          <summary className="cursor-pointer flex w-fit items-center gap-2 rounded-sm text-primary font-medium focus-visible:outline-ring">
            <History size={16} />
            Delivery history
            <ChevronDown size={15} className="group-open:rotate-180 motion-safe:transition-transform" />
          </summary>
          <ol className="grid gap-2 pt-3 max-h-36 overflow-auto motion-safe:animate-reveal">
            {result.history.map((e, i) => (
              <li key={e.time + "-" + i} className="flex gap-2 justify-between max-sm:flex-col">
                <span className="wrap-anywhere">{e.action}</span>
                <time className="shrink-0 text-muted-foreground">{new Date(e.time).toLocaleString()}</time>
              </li>
            ))}
            {report.sentAt && (
              <li className="flex justify-between">
                {account.demo ? "Sample delivery" : "Delivery recorded"}
                <span>{report.sentAt}</span>
              </li>
            )}
            {!report.sentAt && !result.history.length && <li>No links or deliveries yet.</li>}
          </ol>
        </details>
      )}
      <output className="sr-only">
        {copied && "Link copied"}
        {!copied && result && (active ? "Link active" : "No active link")}
      </output>
    </section>
  )
}
