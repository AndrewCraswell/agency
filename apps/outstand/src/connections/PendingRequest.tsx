import { Badge } from "@buildkitgg/shadcn/badge"
import { Button, buttonVariants } from "@buildkitgg/shadcn/button"
import { Check, Hourglass, Link } from "lucide-react"
import { ChannelMark } from "../compose/ChannelMark"
import { useOrganization } from "../context"
import { platformName, type Invitation } from "../domain/connections"
import { expiryDate } from "./request"
import { CopyPortalLink } from "./RequestDraft"

export function PendingRequest({ item }: { item: Invitation }) {
  const { workspace, reveal } = useOrganization()

  if (!item.inviteUrl) {
    return null
  }

  return (
    <div className="connection-surface flex flex-wrap gap-3 items-center border rounded-xl px-3.5 py-2.5">
      <span className="size-8 rounded-lg bg-secondary text-primary grid place-items-center">
        <Link size={16} aria-hidden="true" />
      </span>
      <div className="grow min-w-0">
        <p className="text-[13px] font-medium wrap-anywhere">Connect link for {workspace.name}</p>
        <small className="wrap-anywhere">
          {item.recipient && item.recipient + ", "}Expires {expiryDate(item.expiresAt)}
        </small>
      </div>
      <div className="flex gap-2 flex-wrap">
        {item.steps.map((step) => (
          <Badge key={step.platform} variant="outline" className="gap-1 py-1 [&_img]:brightness-0 dark:[&_img]:invert">
            <ChannelMark channel={platformName(step.platform)} decorative />
            {platformName(step.platform)}
            {step.connected ? <Check /> : <Hourglass className="size-3" />}
            <span className="sr-only">{step.connected ? "Connected" : "Waiting for client"}</span>
          </Badge>
        ))}
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        <a
          href={item.inviteUrl}
          target="_blank"
          className={buttonVariants({ variant: "outline", size: "sm", className: "text-[13px]" })}
          rel="noreferrer"
        >
          Preview portal
        </a>
        <CopyPortalLink link={item.inviteUrl} />
        <Button
          variant="ghost"
          size="sm"
          aria-label={"Details for " + (item.recipient || workspace.name)}
          onClick={() => reveal("11.06", item.id)}
        >
          Details
        </Button>
      </div>
    </div>
  )
}
