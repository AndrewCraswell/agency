import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { useState } from "react"
import { ChannelMark } from "../compose/ChannelMark"
import { useOrganization } from "../context"
import {
  type Advertising,
  type AdCommand,
  adChannels,
  available,
  money,
  parseBudget,
  paidResults
} from "../domain/advertising"
import { Choice } from "../ui/Choice"
import { Field } from "../ui/Field"

interface Props {
  book: Advertising
  busy: boolean
  admin: boolean
  now: number
  submit: (command: AdCommand) => Promise<boolean>
}

export function AdAccounts({ book, busy, admin, submit, now }: Props) {
  const { draft } = useOrganization()
  const [name, rename] = useState("")
  const [limit, cap] = useState("")
  const [platform, choose] = useState(draft.channels.find((c) => adChannels.includes(c)) ?? adChannels[0])
  const [edit, select] = useState("")
  const current = book.accounts.find((a) => a.id === edit)

  function reset() {
    select("")
    cap("")
    rename("")
  }

  async function save() {
    if (
      await submit({
        action: "account",
        id: current?.id,
        name,
        platform,
        limit: parseBudget(limit),
        paused: current?.paused ?? false
      })
    ) {
      reset()
    }
  }

  return (
    <>
      <div className="space-y-1">
        <h2>Ad accounts</h2>
        <p className="text-muted-foreground">Limits include simulated spend and reserved budgets for this client.</p>
      </div>
      {book.accounts.map((a) => (
        <section key={a.id} className="border rounded-xl p-4 grid gap-3">
          <h3 className="flex gap-2 items-center wrap-anywhere">
            <ChannelMark channel={a.platform} />
            {a.name}
          </h3>
          <p>
            {money(available(book, a.id, now))} left of {money(a.limit)}
            {a.paused ? " / Paused" : ""}
          </p>
          {admin && (
            <div className="flex gap-2">
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => {
                  select(a.id)
                  rename(a.name)
                  cap(String(a.limit / 100))
                  choose(a.platform)
                }}
              >
                Edit
              </Button>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => submit({ ...a, action: "account", paused: !a.paused })}
              >
                {a.paused ? "Resume" : "Pause"}
              </Button>
            </div>
          )}
        </section>
      ))}
      {admin ? (
        <div className="grid gap-4">
          <h2>{current ? "Edit account" : "Add ad account"}</h2>
          <Field label="Account name" value={name} onChange={rename} />
          {!current && <Choice label="Platform" value={platform} options={adChannels} onChange={choose} />}
          <Field label="Spending limit (USD)" type="number" value={limit} onChange={cap} />
          <div className="flex gap-2">
            <Button
              disabled={busy || !name.trim() || name.trim().length > 90 || parseBudget(limit) < 100}
              onClick={save}
            >
              {current ? "Save account" : "Add account"}
            </Button>
            {current && (
              <Button disabled={busy} variant="outline" onClick={reset}>
                Cancel
              </Button>
            )}
          </div>
        </div>
      ) : (
        <p>Ask an admin to add or update an ad account.</p>
      )}
    </>
  )
}

export function Campaigns({ book, busy, admin, submit, now }: Props) {
  const { account, data, edit } = useOrganization()
  const rows = book.campaigns.map((c) => ({ c, result: paidResults(c, now) }))
  const spend = rows.reduce((total, row) => total + row.result.spend, 0)

  return (
    <>
      <div className="space-y-2">
        <h2>Paid performance</h2>
        <small>Simulated results for this client. Each day’s budget starts when the day begins.</small>
      </div>
      {!rows.length ? (
        <p>No boosts yet. Plan a boost for this post to get started.</p>
      ) : (
        <div className="grid grid-cols-3 p-4 bg-secondary rounded-xl text-secondary-foreground gap-2">
          <div>
            <small>Spent</small>
            <h3>{money(spend)}</h3>
          </div>
          <div>
            <small>Reach</small>
            <h3>{rows.reduce((total, row) => total + row.result.reach, 0).toLocaleString()}</h3>
          </div>
          <div>
            <small>Clicks</small>
            <h3>{rows.reduce((total, row) => total + row.result.clicks, 0).toLocaleString()}</h3>
          </div>
        </div>
      )}
      {rows.map(({ c, result }) => {
        const ad = book.accounts.find((a) => a.id === c.account)
        const post = data.posts.find((p) => p.id === c.post)
        const stale = !post || post.revision !== c.revision

        return (
          <section key={c.id} className="space-y-3 border p-4 rounded-xl wrap-anywhere">
            <Badge variant="secondary">
              {ad?.paused && result.state === "Waiting for publication" ? "Paused" : result.state}
            </Badge>
            <h3>
              {c.title} / Version {c.revision}
            </h3>
            <small>
              {ad?.name} / {ad?.platform}
            </small>
            <p>
              {money(c.budget)} over {c.days} {c.days === 1 ? "day" : "days"} for {c.audience}
            </p>
            <p>
              {money(result.spend)} spent, {result.reach.toLocaleString()} reached, {result.clicks.toLocaleString()}{" "}
              clicks
            </p>
            {post && (
              <Button size="sm" variant="link" onClick={() => edit(post)}>
                View post
              </Button>
            )}
            {!c.closed && result.state !== "Complete" && (
              <>
                {stale && <p role="alert">The post changed. Cancel this boost and review the latest version.</p>}
                <div className="flex gap-2 flex-wrap">
                  {!c.approvedBy && admin && (
                    <>
                      <Button
                        onClick={() => submit({ action: "approve", id: c.id })}
                        disabled={busy || ad?.paused || stale}
                      >
                        Approve boost
                      </Button>
                      <Button variant="outline" onClick={() => submit({ action: "decline", id: c.id })} disabled={busy}>
                        Decline
                      </Button>
                    </>
                  )}
                  {(admin || (!c.approvedBy && c.requestedBy === (account.session?.user ?? "sample"))) && (
                    <Button variant="ghost" disabled={busy} onClick={() => submit({ action: "cancel", id: c.id })}>
                      Cancel boost
                    </Button>
                  )}
                </div>
              </>
            )}
          </section>
        )
      })}
    </>
  )
}
