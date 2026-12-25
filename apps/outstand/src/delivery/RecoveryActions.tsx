import { Button } from "@buildkitgg/shadcn/button"
import { ExternalLink, Pencil, RefreshCw, Send } from "lucide-react"
import { connected } from "../application/deliveryPolicy"
import type { RecoveryTarget } from "../application/deliveryRecovery"
import { useOrganization } from "../context"
import { canManage } from "../domain/identity"
import { targetsFor, useRecovery } from "./useRecovery"

function Actions({ target }: { target: RecoveryTarget }) {
  const { channel, job, account: destination } = target
  const { account, draft, edit, reveal, now, id } = useOrganization()
  const { submit, status, error } = useRecovery()
  const label = { ready: "Retry", saving: "Queuing…", saved: "Queued" }[status]
  const detailed = id === "06.04"

  if (!connected(destination, now.getTime())) {
    return canManage(account.session) ? (
      <div className="flex gap-3">
        <Button variant="secondary" onClick={() => reveal("11.02", destination.id)}>
          <RefreshCw />
          <span className="grow">Reconnect</span>
        </Button>
        {detailed && (
          <Button variant="outline" onClick={() => reveal("11.05", destination.id)}>
            <Send />
            <span className="grow">Ask client</span>
          </Button>
        )}
      </div>
    ) : (
      <small>Ask an admin to reconnect this account.</small>
    )
  }

  return (
    <>
      <div className="flex gap-3">
        <Button
          variant="secondary"
          disabled={status !== "ready"}
          onClick={() => edit(draft, "06.05", { channel, attempt: job?.attempt })}
        >
          <Pencil />
          <span className="grow">{draft.format === "Article" ? "Edit article" : "Edit caption"}</span>
        </Button>
        {job ? (
          <Button
            variant="outline"
            disabled={status !== "ready"}
            aria-label={"Retry on " + destination.name}
            onClick={() => submit({ retry: job })}
          >
            <RefreshCw />
            <span className="grow" aria-live="polite">
              {label}
            </span>
          </Button>
        ) : (
          detailed && (
            <Button variant="outline" onClick={() => edit(draft, "02.09")}>
              <ExternalLink />
              <span className="grow">View original</span>
            </Button>
          )
        )}
      </div>
      {error && (
        <small role="alert" className="block whitespace-normal">
          {error}
        </small>
      )}
    </>
  )
}

export function RecoveryActions({ channel }: { channel: string }) {
  const state = useOrganization()
  const { draft, data, edit } = state
  const targets = targetsFor(state).filter((target) => target.channel === channel)
  const corrections = Object.entries(draft.delivery?.[channel]?.corrections ?? {})

  return (
    <div className="grid gap-2">
      {targets.map((target) => (
        <fieldset key={target.job?.attempt ?? target.account.id} aria-label={target.account.name}>
          {targets.length + corrections.length > 1 && <small>{target.account.name}</small>}
          <Actions target={target} />
        </fieldset>
      ))}
      {corrections.map(([accountId, postId]) => {
        const post = data.posts.find((item) => item.id === postId && item.workspaceId === draft.workspaceId)
        const name = data.accounts.find((item) => item.id === accountId)?.name

        return (
          post && (
            <Button
              key={postId}
              variant="outline"
              aria-label={"View correction for " + (name ?? channel)}
              onClick={() => edit(post, "02.09")}
            >
              View correction
            </Button>
          )
        )
      })}
    </div>
  )
}
