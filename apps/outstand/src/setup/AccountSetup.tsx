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
import { SetupActions } from "./SetupActions"

export function AccountSetup() {
  const { workspace, data, settings } = useOrganization()
  const { connected, requestable: chosen } = accountChoices(data, workspace.id)
  const { connect, busy, enabled, error } = useConnection(chosen[0] || "", { load: false })
  const [expanded, toggle] = useState(false)

  const available = channels.filter(canRequest)
  const featured = ["Instagram", "Facebook", "LinkedIn", "TikTok", "YouTube", "Google Business"]

  const platforms = expanded ? available : featured
  const more = chosen.filter((name) => !platforms.includes(name))

  return (
    <>
      <div className="grid gap-[18px]">
        <h1>Connect your accounts</h1>
        <p>Choose the accounts you manage or prepare a request for your client. You can draft while you wait.</p>
      </div>
      <div className="grid grid-cols-2 gap-3.5 pt-1">
        {platforms.map((platform) => {
          const selected = chosen.includes(platform)
          const linked = connected.has(platform)

          return (
            <Label
              className={
                "flex cursor-pointer has-disabled:cursor-default rounded-xl h-[71px] items-center gap-4 px-4 border text-[15px] [&>svg]:size-5 " +
                (selected ? "bg-secondary border-primary" : "hover:bg-muted")
              }
              key={platform}
            >
              <ChannelMark channel={platform} decorative />
              <span className="grow font-medium">{platform}</span>
              {linked && <small>Connected</small>}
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
        <Button variant="outline" className="self-start w-59 text-[13px]" onClick={() => toggle(!expanded)}>
          <Plus />
          {expanded ? "Show fewer platforms" : "Show more platforms"}
        </Button>
      )}
      <small className="mt-6 text-sm">
        {chosen.length} of {available.length} platforms selected
        {more.length > 0 && ", including " + new Intl.ListFormat("en").format(more)}
      </small>
      <Progress
        value={(chosen.length / available.length) * 100}
        className="-mt-2 mb-4"
        aria-label="Selected platforms"
      />
      {error && <p role="alert">{error}</p>}
      <SetupActions
        navigation={{ back: "12.02", skip: "12.04" }}
        icon={ExternalLink}
        disabled={!enabled || busy}
        onContinue={() => connect()}
        label={"Connect " + (chosen[0] || "account")}
      />
    </>
  )
}
