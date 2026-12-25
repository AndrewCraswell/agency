import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Lock } from "lucide-react"
import { useState } from "react"
import { setBudget } from "../application/planning"
import { ChannelMark } from "../compose/ChannelMark"
import { useOrganization } from "../context"
import { Choice } from "../ui/Choice"
import { Field } from "../ui/Field"

export function Budget({ parent }: { parent: string }) {
  const { account, data, change, go, flush, draft: p, nameOf } = useOrganization()
  const key = "budget-" + p.id
  const [amount, setAmount] = useState(data.preferences[key] ?? "")
  const [duration, setDuration] = useState(data.preferences[key + "-days"] ?? "5")
  const [audience, setAudience] = useState(data.preferences[key + "-audience"] ?? "")
  const [platform, setPlatform] = useState(data.preferences[key + "-platform"] ?? p.channels[0])
  const valid = Number.isFinite(Number(amount)) && Number(amount) > 0 && !!platform

  if (account.session?.access === "Contributor") {
    return null
  }

  return (
    <>
      <Badge variant="secondary" className="h-6 rounded-md px-3 mt-1 bg-amber-100 text-amber-900">
        Private plan
      </Badge>
      <div className="mt-4 grid gap-2 [&>div]:w-full [&_select]:w-full [&_select]:h-10">
        <h3 className="text-[13px]">Advertising channel</h3>
        <Choice label="Advertising channel" options={p.channels} value={platform} onChange={setPlatform} />
      </div>
      <div className="grid grid-cols-2 gap-4 my-3 [&_input]:h-10 [&_label]:text-[13px]">
        <Field label="Total budget (USD)" type="number" value={amount} onChange={setAmount} />
        <Field label="Days" type="number" value={duration} onChange={setDuration} />
      </div>
      <div className="space-y-5 [&_input]:h-10 [&_label]:text-[13px]">
        <Field label="Audience" value={audience} onChange={setAudience} />
        <small>
          {nameOf(p.workspaceId)} / {p.title}
        </small>
      </div>
      <div className="border rounded-xl p-4 space-y-4 min-h-[182px] mt-5">
        <small>Daily budget</small>
        <h1>
          {valid && Number(duration) > 0
            ? (Number(amount) / Number(duration)).toLocaleString("en-US", { style: "currency", currency: "USD" })
            : "—"}
        </h1>
        <p>Reach estimates require a connected ad account.</p>
        <div className="flex gap-1">{platform && <ChannelMark channel={platform} />}</div>
      </div>
      <p className="bg-secondary text-secondary-foreground rounded-lg px-4 py-3 text-[13px] mt-4 flex items-center gap-3">
        <Lock size={16} />
        No ad will run or spend money.
      </p>
      <div className="mt-auto flex gap-3 justify-end pt-[22px] border-t [&>button]:text-[13px]">
        <Button className="w-[86px]" variant="outline" onClick={() => go(parent)}>
          Cancel
        </Button>
        <Button
          className="w-40"
          disabled={!valid || !Number.isInteger(Number(duration)) || Number(duration) < 1}
          onClick={async () => {
            change((w) => setBudget(w, key, { amount, duration, audience, platform }), "Saved budget")

            if (await flush()) {
              go(parent)
            }
          }}
        >
          Save budget
        </Button>
      </div>
    </>
  )
}
