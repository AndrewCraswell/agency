import { Button } from "@buildkitgg/shadcn/button"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { toast } from "@buildkitgg/shadcn/toast"
import { Link, Copy, ExternalLink, FileText, LoaderCircle } from "lucide-react"
import { useState, useEffect } from "react"
import { scopeHeaders } from "../adapters/scope"
import { listReviewLinks, updateReviewLink, type Invitation, type CreatedLink } from "../adapters/sharing"
import { workspaceChannels } from "../application/reviewQueue"
import { useOrganization } from "../context"
import { eligible } from "../domain/access"
import { reviewers, pendingFor } from "../domain/approval"
import { canManage } from "../domain/identity"
import { TestMailbox } from "../shell/TestMailbox"
import { reviewDate, reviewMoment } from "./reviewState"

async function copy(value: string) {
  try {
    await navigator.clipboard.writeText(value)
    toast.add({ title: "Link copied" })
  } catch {
    toast.add({ title: "Select the link and copy it from the address bar." })
  }
}

export function ReviewLinks() {
  const { draft, edit, queries, account, data, version, flush, now } = useOrganization()
  const workspaceId = draft.workspaceId

  const posts = queries.posts.filter(
    (p) => p.workspaceId === workspaceId && p.clientReview?.length && ["In review", "Approved"].includes(p.status)
  )

  const recipients = [...new Set([...posts.flatMap((p) => p.reviewEmails ?? []), ...reviewers(data, workspaceId)])]
  const [email, address] = useState(recipients[0] ?? "")
  const ready = posts.filter((p) => p.status === "Approved" && !p.reviewMembersOnly)
  const [ids, select] = useState(() => ready.filter((p) => p.id === draft.id || ready.length === 1).map((p) => p.id))
  const [links, show] = useState<Invitation[]>([])
  const [result, display] = useState<CreatedLink>()
  const [editing, expand] = useState(false)
  const [busy, wait] = useState(false)
  const [error, fail] = useState("")
  const [loadState, setLoadState] = useState<"loading" | "failed" | "ready">("loading")
  const [simulateFailure, setSimulateFailure] = useState(false)
  const recipient = email.trim().toLowerCase()

  const available = ready.filter(
    (p) =>
      (p.reviewEmails?.includes(recipient) ?? eligible(data, workspaceId, recipient)) && pendingFor(p, recipient).length
  )

  const selected = available.filter((p) => ids.includes(p.id)).map((p) => p.id)
  const days = Number.parseInt(data.preferences[workspaceId + "Review links expire after"] || "14", 10)
  const lifetime = [7, 14, 30].includes(days) ? days : 14
  const allowed = canManage(account.session)
  const scope = scopeHeaders(account.session)["X-Outstand-Scope"] ?? ""
  const preview = account.preview
  const [refresh, reload] = useState(0)

  useEffect(() => {
    if (!allowed) {
      return
    }

    const abort = new AbortController()

    async function list() {
      const result = await listReviewLinks(workspaceId, scope, preview, abort.signal)

      if (!abort.signal.aborted) {
        show(result)
        setLoadState("ready")
      }
    }

    list().catch(() => {
      if (!abort.signal.aborted) {
        setLoadState("failed")
      }
    })

    return () => abort.abort()
  }, [allowed, workspaceId, preview, scope, refresh])

  function refreshLinks() {
    setLoadState("loading")
    reload((v) => v + 1)
  }

  async function submit(action: "invite" | "renew" | "revoke", id?: string) {
    if (busy) {
      return
    }

    fail("")
    display(undefined)
    wait(true)

    try {
      if (!(await flush())) {
        fail("Save your changes before sharing a review link.")

        return
      }

      const result = await updateReviewLink(account, {
        action,
        workspaceId,
        id,
        posts: selected,
        email: recipient,
        simulateFailure: action === "invite" && simulateFailure,
        revision: version
      })

      if ("error" in result && result.error) {
        fail(result.error)

        return
      }

      if ("deliveryFailed" in result && result.deliveryFailed) {
        setSimulateFailure(false)
      } else {
        display(result.value)
      }

      expand(false)
      refreshLinks()

      if (action === "revoke") {
        toast.add({ title: "Guest access revoked" })
      }
    } catch {
      fail("Couldn’t confirm the change. Check the links below before trying again.")
      refreshLinks()
    } finally {
      wait(false)
    }
  }

  return (
    <>
      {allowed && (
        <Button
          className="mt-3 text-[13px]"
          disabled={busy}
          onClick={() => {
            expand(!editing)
            display(undefined)
            fail("")
            setSimulateFailure(false)
          }}
        >
          <Link />
          <span className="grow">{editing ? "Cancel" : "Share selected posts"}</span>
        </Button>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {allowed && loadState === "loading" && (
        <output className="flex items-center gap-2 text-muted-foreground">
          <LoaderCircle className="motion-safe:animate-spin" size={16} />
          Loading shared links…
        </output>
      )}
      {allowed && loadState === "failed" && (
        <div className="flex flex-wrap gap-2 items-center justify-between" role="alert">
          <span>Couldn’t load guest links.</span>
          <Button variant="outline" onClick={refreshLinks}>
            Try again
          </Button>
        </div>
      )}
      {editing && (
        <form
          className="grid gap-4 border-b pb-6"
          onSubmit={(e) => {
            e.preventDefault()
            void submit("invite")
          }}
        >
          <Label className="grid gap-2">
            Reviewer email
            <Input type="email" required value={email} list="reviewers" onChange={(e) => address(e.target.value)} />
          </Label>
          <datalist id="reviewers">
            {recipients.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </datalist>
          {available.map((p) => (
            <Label key={p.id} className="flex gap-3">
              <Checkbox
                checked={ids.includes(p.id)}
                onCheckedChange={(v) => select(v ? [...ids, p.id] : ids.filter((id) => id !== p.id))}
              />
              <span className="grid gap-1">
                {p.title}
                <small>{pendingFor(p, recipient).join(", ")}</small>
              </span>
            </Label>
          ))}
          {!available.length && (
            <p>
              {ready.length
                ? "No posts need approval from this reviewer."
                : "No posts are ready for guest review. Check internal approval and guest access."}
            </p>
          )}
          <small aria-live="polite">
            {selected.length} {selected.length === 1 ? "post" : "posts"} selected. This link expires in {lifetime} days.
          </small>
          <small>The invitation and a separate code go to the test inbox. No email leaves this device.</small>
          {account.demo && import.meta.env.DEV && (
            <Label className="text-[13px]">
              <Checkbox checked={simulateFailure} onCheckedChange={setSimulateFailure} />
              Simulate a delivery failure
            </Label>
          )}
          <Button type="submit" disabled={!selected.length || busy || !recipient}>
            {busy ? "Creating link…" : "Create review link"}
          </Button>
        </form>
      )}
      {result && (
        <section
          className="p-4 grid gap-3 rounded-xl bg-secondary text-secondary-foreground motion-safe:animate-reveal"
          aria-label="Guest access"
        >
          <output className="font-semibold">Invitation sent to the test inbox</output>
          <small>The reviewer’s code expires in 10 minutes.</small>
          <TestMailbox account={account} />
          <Button
            render={<a aria-label="Open guest review" href={result.url} target="_blank" rel="noreferrer" />}
            nativeButton={false}
          >
            <ExternalLink />
            Open guest review
          </Button>
        </section>
      )}
      {allowed &&
        loadState === "ready" &&
        links.map((item) => (
          <section
            aria-label={"Review link for " + item.email}
            className="space-y-5 pt-3.5 pb-8 border-b"
            key={item.id}
          >
            <div className="flex gap-3 items-center">
              <span className="bg-secondary text-primary size-[38px] grid place-items-center rounded-lg">
                <Link size={16} />
              </span>
              <div className="grid min-w-0 gap-1">
                <h3 className="wrap-anywhere">{item.email}</h3>
                <small>
                  {item.count} {item.count === 1 ? "post" : "posts"}, expires {reviewMoment(item.expires)}
                  {item.verified ? " / Verified" : ""}
                </small>
              </div>
            </div>
            {item.expires <= now.getTime() && (
              <p className="text-muted-foreground">This link expired. Share the current versions in a new link.</p>
            )}
            {item.codeExpired && item.expires > now.getTime() && (
              <p className="rounded-lg bg-muted p-3 text-[13px]">The reviewer needs a new code to open this link.</p>
            )}
            {item.deliveryFailed && (
              <p role="alert" className="text-sm rounded-lg bg-destructive/5 text-destructive p-3">
                The invitation didn’t reach the test inbox. Retry delivery to activate this link and issue a new code.
              </p>
            )}
            {item.expires > now.getTime() && (
              <div className="flex flex-wrap gap-3 [&>button]:text-[13px]">
                {!item.deliveryFailed && (
                  <Button variant="outline" onClick={() => copy(item.url)}>
                    <Copy />
                    Copy link
                  </Button>
                )}
                <Button variant="outline" disabled={busy} onClick={() => submit("renew", item.id)}>
                  {item.deliveryFailed ? "Retry delivery" : "New code"}
                </Button>
                <Button variant="destructive" disabled={busy} onClick={() => submit("revoke", item.id)}>
                  Revoke
                </Button>
              </div>
            )}
          </section>
        ))}
      {(!allowed || (!links.length && loadState === "ready")) && !editing && !result && (
        <small>
          {allowed
            ? "No active links. Only internally approved posts can be shared."
            : "Ask an organization admin to create a review link."}
        </small>
      )}
      {!editing &&
        posts.map((p) => (
          <section className="grid gap-5 pt-3.5 pb-8 border-b" key={p.id}>
            <div className="flex items-center gap-3">
              <span className="size-[38px] shrink-0 grid place-items-center bg-secondary text-primary rounded-lg">
                <FileText size={16} />
              </span>
              <div className="grid gap-1">
                <h3 className="wrap-anywhere">{p.title}</h3>
                <small>
                  {workspaceChannels(p).join(", ")} / {reviewDate(p)}
                </small>
              </div>
            </div>
            <div className="flex flex-wrap gap-3 [&_button]:text-[13px] [&_button]:min-w-[145px]">
              {p.reviewMembersOnly ? (
                <small>Workspace members only</small>
              ) : (
                <Button variant="outline" onClick={() => edit(p, "07.06")}>
                  Preview guest review
                </Button>
              )}
              <Button variant="secondary" onClick={() => edit(p, "07.02")}>
                {p.status === "In review" ? "Review internally" : "View post"}
              </Button>
            </div>
          </section>
        ))}
      {!posts.length && <p>No client reviews planned.</p>}
    </>
  )
}
