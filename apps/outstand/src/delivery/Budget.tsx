import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { NativeSelect, NativeSelectOption } from "@buildkitgg/shadcn/native-select"
import { Lock, Settings2 } from "lucide-react"
import { useEffect, useState } from "react"
import { organizationHeaders, postJson, readJson } from "../adapters/httpClient"
import { hash } from "../application/deliveryPolicy"
import { samePost } from "../application/draftRecovery"
import type { Account } from "../application/organizationSession"
import { ChannelMark } from "../compose/ChannelMark"
import { useOrganization } from "../context"
import { type Advertising, type AdCommand, advertising, available, money, parseBudget } from "../domain/advertising"
import { channelVersion } from "../domain/approval"
import { canManage, canSchedule } from "../domain/identity"
import { Choice } from "../ui/Choice"
import { Field } from "../ui/Field"
import { AdAccounts, Campaigns } from "./Campaigns"

async function request(
  account: Account,
  workspaceId: string,
  edit?: { revision: number; command: AdCommand },
  signal?: AbortSignal
) {
  const response = await postJson("/api/advertising", { workspaceId, edit }, organizationHeaders(account), signal)

  return advertising.parse(await readJson(response))
}

export function Budget({ parent, manage }: { parent: string; manage?: { workspaceId: string; close: () => void } }) {
  const { account, data, draft: p, go, now, reload } = useOrganization()
  const [book, update] = useState<Advertising>()
  const [busy, wait] = useState(false)
  const [error, fail] = useState("")
  const [section, show] = useState(manage ? "results" : "plan")
  const [amount, setAmount] = useState("")
  const [days, setDays] = useState("5 days")
  const [audience, setAudience] = useState("")
  const [selected, select] = useState("")
  const admin = canManage(account.session)
  const workspaceId = manage?.workspaceId ?? p.workspaceId
  const enabled = import.meta.env.DEV && canSchedule(account.session) && (!!manage || p.format !== "Article")
  useEffect(() => {
    if (!enabled) {
      return
    }

    const controller = new AbortController()
    void request(account, workspaceId, undefined, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          update(result)
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          fail("Couldn’t load ad accounts. Reopen the panel to try again.")
        }
      })

    return () => controller.abort()
  }, [account, workspaceId, enabled])

  if (!enabled) {
    return <p>Boosts are available for social posts in the local simulator.</p>
  }

  if (!book) {
    return error ? <p role="alert">{error}</p> : <output>Loading ad accounts…</output>
  }

  const choices = book.accounts.filter((a) => !a.paused && p.channels.includes(a.platform))
  const ad = choices.find((a) => a.id === selected) ?? choices[0]
  const budget = parseBudget(amount)
  const duration = Number.parseInt(days, 10)
  const remaining = ad ? available(book, ad.id, now.getTime()) : 0
  const saved = data.posts.find((item) => item.id === p.id)
  const dirty = !samePost(p, saved)

  const valid =
    !!ad && budget >= 100 && budget <= remaining && !!audience.trim() && audience.trim().length <= 150 && !dirty

  const review = data.preferences[workspaceId + "Require approval for boosts"] !== "no"
  const props = { book, busy, submit, admin, now: now.getTime() }

  function switchTo(value: string) {
    fail("")
    show(value)
  }

  async function submit(command: AdCommand) {
    if (!book || busy) {
      return false
    }

    wait(true)
    fail("")

    try {
      const result = await request(account, workspaceId, { revision: book.revision, command })
      update(result)

      if (!(await reload())) {
        fail("Boost saved. Reload to see the latest results.")
      }

      return true
    } catch (e) {
      fail(e instanceof Error ? e.message : "Couldn’t save changes. Try again.")

      return false
    } finally {
      wait(false)
    }
  }

  async function plan() {
    if (!ad || !valid) {
      return
    }

    const version = await hash(channelVersion(p, ad.platform))

    if (
      await submit({
        action: "request",
        account: ad.id,
        post: p.id,
        revision: p.revision,
        budget,
        days: duration,
        audience,
        version
      })
    ) {
      switchTo("results")
    }
  }

  return (
    <>
      <div className="flex gap-2 items-center justify-between mt-2.5">
        {!manage &&
          (section === "plan" ? (
            <Badge variant="secondary" className="h-6 rounded-md px-3 bg-amber-100 text-amber-900">
              {review ? "Needs approval" : "Simulation"}
            </Badge>
          ) : (
            <Button size="sm" variant="outline" onClick={() => switchTo("plan")}>
              Plan boost
            </Button>
          ))}
        <div className="flex items-center gap-1">
          <Button size="sm" variant={section === "results" ? "secondary" : "ghost"} onClick={() => switchTo("results")}>
            Boosts ({book.campaigns.length})
          </Button>
          <Button
            size="icon-sm"
            aria-label="Manage ad accounts"
            title="Manage ad accounts"
            variant={section === "accounts" ? "secondary" : "ghost"}
            onClick={() => switchTo("accounts")}
          >
            <Settings2 />
          </Button>
        </div>
      </div>
      {section === "accounts" && <AdAccounts {...props} />}
      {section === "results" && <Campaigns {...props} />}
      {section === "plan" && (
        <>
          {ad ? (
            <div className="grid gap-2 mt-2 [&>div]:w-full [&_select]:w-full [&_select]:h-10">
              <h3 className="text-[13px]">Ad account</h3>
              <NativeSelect aria-label="Ad account" value={ad.id} onChange={(e) => select(e.target.value)}>
                {choices.map((a) => (
                  <NativeSelectOption key={a.id} value={a.id}>
                    {a.name} / {a.platform}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
          ) : (
            <div className="space-y-3 rounded-xl border p-4">
              <p>No active ad account matches these channels.</p>
              <Button variant="outline" onClick={() => switchTo("accounts")}>
                {admin ? "Add ad account" : "View ad accounts"}
              </Button>
            </div>
          )}
          <div className="grid grid-cols-2 gap-4 my-2 [&_input]:h-10 [&_label]:text-[13px] [&_select]:w-full [&_select]:h-10">
            <Field label="Total budget (USD)" type="number" value={amount} onChange={setAmount} />
            <div className="grid gap-2 [&>div]:w-full">
              <h3 className="text-[13px]">Duration</h3>
              <Choice
                label="Duration"
                options={Array.from({ length: 30 }, (_, i) => (i === 0 ? "1 day" : i + 1 + " days"))}
                value={days}
                onChange={setDays}
              />
            </div>
          </div>
          <div className="space-y-4 [&_input]:h-10 [&_label]:text-[13px]">
            <Field label="Audience" value={audience} onChange={setAudience} />
            <small>{ad ? money(remaining) + " available on " + ad.name : "Choose a matching account first."}</small>
          </div>
          <div className="border rounded-xl p-4 space-y-4 min-h-[182px] mt-5">
            <small>Estimated reach</small>
            <h1>{budget && ad ? (budget * 2).toLocaleString() + " people" : "—"}</h1>
            <p>{budget ? money(Math.round(budget / duration)) + " per day" : "Enter a budget to estimate reach."}</p>
            {ad && <ChannelMark channel={ad.platform} />}
          </div>
          <p className="bg-secondary text-secondary-foreground rounded-lg px-4 py-3 text-[13px] mt-4 flex items-center gap-3">
            <Lock size={16} />
            Simulation only. No ad will run or spend money.
          </p>
          {dirty && <output>Save your post before requesting a boost.</output>}
          {amount && (!budget || budget < 100 || budget > remaining) && (
            <p role="alert">Enter at least $1 within the available limit, with up to two decimal places.</p>
          )}
          {audience.trim().length > 150 && <p role="alert">Use 150 characters or fewer for the audience.</p>}
        </>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <div className="mt-auto flex gap-3 justify-end pt-[22px] border-t [&>button]:text-[13px]">
        <Button
          className="w-[86px]"
          variant="outline"
          onClick={() => (manage ? manage.close() : go(parent, { post: p.id }))}
        >
          {section === "plan" ? "Cancel" : "Done"}
        </Button>
        {section === "plan" && (
          <Button className="w-40" disabled={!valid || busy} onClick={plan}>
            {review ? "Request approval" : "Simulate boost"}
          </Button>
        )}
      </div>
    </>
  )
}
