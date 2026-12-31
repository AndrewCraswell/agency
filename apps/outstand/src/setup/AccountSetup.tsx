import { Button } from "@buildkitgg/shadcn/button"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Label } from "@buildkitgg/shadcn/label"
import { Progress } from "@buildkitgg/shadcn/progress"
import { Plus, ExternalLink } from "lucide-react"
import { useState } from "react"
import { ChannelMark } from "../compose/ChannelMark"
import { accountChoices, canRequest } from "../connections/request"
import { useConnection } from "../connections/useConnection"
import { useOrganization } from "../context"
import { channels } from "../domain/model"
import { Choice } from "../ui/Choice"
import { SetupActions } from "./SetupActions"

export function AccountSetup() {
  const { workspace, data, settings, go } = useOrganization()
  const { connected, requestable: chosen } = accountChoices(data, workspace.id)
  const [direct, choose] = useState("")
  const next = chosen.includes(direct) ? direct : chosen[0]
  const { connect, busy, enabled, error } = useConnection(next || "", { load: false })
  const finished = !chosen.length && connected.size > 0
  const [expanded, toggle] = useState(false)

  const available = channels.filter(canRequest)
  const featured = ["Instagram", "Facebook", "LinkedIn", "TikTok", "YouTube", "Google Business"]

  const platforms = expanded ? available : featured
  const more = chosen.filter((name) => !platforms.includes(name))

  const action = finished ? "Continue to drafts" : "Connect " + (next || "account")

  return (
    <>
      <div className="grid gap-[18px]">
        <h1>Connect your accounts</h1>
        <p>Choose the accounts you manage or send a link to the client. You can draft posts while you wait.</p>
      </div>
      <div className="grid sm:grid-cols-2 gap-3.5 pt-1">
        {platforms.map((platform) => {
          const selected = chosen.includes(platform)
          const linked = connected.has(platform)

          return (
            <Label
              data-motion={expanded && !featured.includes(platform) ? "reveal" : undefined}
              className={
                "flex cursor-pointer has-disabled:cursor-default rounded-xl xl:min-h-[71px] min-h-14 items-center max-xl:gap-2 gap-3 max-xl:px-2 px-4 motion-safe:transition-colors border text-[15px] [&>svg]:size-5 " +
                (selected ? "bg-secondary border-primary" : "hover:bg-muted")
              }
              key={platform}
            >
              <ChannelMark channel={platform} decorative />
              <span className="grow min-w-0 whitespace-normal font-medium">{platform}</span>
              {linked && <small className="max-xl:sr-only">Connected</small>}
              <Checkbox
                disabled={linked}
                checked={selected || linked}
                onCheckedChange={() =>
                  settings(
                    "request-" + workspace.id,
                    (selected ? chosen.filter((c) => c !== platform) : [...chosen, platform]).join(",")
                  )
                }
              />
            </Label>
          )
        })}
      </div>
      {(expanded || platforms.length < available.length) && (
        <Button
          aria-expanded={expanded}
          variant="outline"
          className="self-start w-59 text-[13px]"
          onClick={() => toggle(!expanded)}
        >
          <Plus />
          {expanded ? "Show fewer platforms" : "Show more platforms"}
        </Button>
      )}
      <div className="xl:mt-4 flex gap-3 flex-wrap items-center justify-between">
        <small aria-live="polite" className="text-sm">
          {connected.size > 0 && connected.size + " connected, "}
          {chosen.length} of {available.length} platforms selected
          {more.length > 0 && ", including " + new Intl.ListFormat("en").format(more)}
        </small>
        {chosen.length > 1 && (
          <div className="flex items-center gap-2 text-xs">
            <span>Connect first</span>
            <Choice label="Connect first" value={next} options={chosen} onChange={choose} />
          </div>
        )}
      </div>
      <Progress
        value={Math.round((chosen.length / available.length) * 100)}
        aria-valuetext={chosen.length + " of " + available.length + " platforms selected"}
        className="-mt-2.5 xl:mb-4"
        aria-label="Selected platforms"
      />

      {error && <p role="alert">{error}</p>}
      <SetupActions
        navigation={{ back: () => go("12.02"), skip: finished ? undefined : "12.04", busy }}
        icon={finished ? undefined : ExternalLink}
        disabled={(!finished && !enabled) || busy}
        onContinue={() => (finished ? go("12.04") : connect())}
        label={busy ? "Connecting…" : action}
      />
    </>
  )
}
