import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { Check, Search, TriangleAlert } from "lucide-react"
import { useState } from "react"
import { useOrganization } from "../context"
import { channels } from "../domain/model"
import { Face } from "../ui/Face"
import { ChannelMark } from "./ChannelMark"
import { usePostAccess } from "./usePostAccess"

export function ChooseChannels({ parent }: { parent: string }) {
  const { data, setDraft, go, draft: p } = useOrganization()
  const [search, find] = useState("")
  const [selected, keep] = useState(p.channels)

  const brand = data.workspaces.find((c) => c.id === p.workspaceId)?.name || ""

  const accounts = data.accounts.filter((a) => a.workspaceId === p.workspaceId)

  const disconnected = accounts
    .filter((a) => selected.includes(a.platform) && a.state === "Disconnected")
    .map((a) => a.platform)

  const query = search.trim().toLowerCase()

  const destinations = [...new Set([...p.channels, ...channels])].flatMap((channel) => {
    const account = accounts.find((a) => a.platform === channel)

    return [channel, account?.name].join(" ").toLowerCase().includes(query) ? [{ channel, account }] : []
  })

  const { editable, contributor } = usePostAccess()

  if (!editable) {
    return <p>This post is read-only. Start a new draft to make changes.</p>
  }

  return (
    <>
      <div className="flex gap-3 items-center mt-1.5 mb-2">
        <Face name={brand} large />
        <h3>{brand}</h3>
      </div>
      <div className="relative">
        <Input
          className="h-10 pr-10"
          aria-label="Search channels"
          placeholder="Search accounts"
          value={search}
          onChange={(e) => find(e.target.value)}
        />
        <Search size={16} className="absolute top-3 right-3 text-muted-foreground pointer-events-none" />
      </div>
      <div className="mt-1.5 min-h-24 grow basis-0 divide-y border-t overflow-y-auto">
        {destinations.map(({ channel: c, account }) => (
          <div key={c} className="flex gap-2 items-center min-h-[72px] px-1">
            <Label className="flex items-center gap-6 flex-1 min-w-0 py-2 [&_img]:size-5">
              <Checkbox
                aria-label={c}
                checked={selected.includes(c)}
                onCheckedChange={(value) => keep(value ? [...selected, c] : selected.filter((n) => n !== c))}
              />
              <ChannelMark channel={c} decorative />
              <span className="min-w-0 grid gap-2 font-semibold">
                {c}
                <small className="truncate font-normal text-[13px]">{account?.name || brand}</small>
              </span>
            </Label>
            {account?.state === "Disconnected" ? (
              <>
                <Badge variant="destructive" className="min-w-36 gap-2 h-[25px] rounded-lg">
                  <TriangleAlert />
                  Disconnected
                </Badge>
                {!contributor && (
                  <Button variant="ghost" className="text-primary text-[13px]" onClick={() => go("11.02")}>
                    Reconnect
                  </Button>
                )}
              </>
            ) : null}
            {account?.state !== "Disconnected" && c === "YouTube" && !p.video && (
              <small className="mr-16">Requires video</small>
            )}
            {!account && (c !== "YouTube" || p.video) && <small>Draft only</small>}
          </div>
        ))}
        {!destinations.length && <p className="p-5 text-muted-foreground">No accounts match your search.</p>}
      </div>
      {!!disconnected.length && (
        <p className="text-amber-800 dark:text-amber-300 -mb-2">
          {new Intl.ListFormat("en").format(disconnected)} can stay in the draft. Reconnect before publishing.
        </p>
      )}
      <div className="flex justify-between gap-3 pt-5 border-t">
        <Button variant="outline" className="w-24" onClick={() => go(parent)}>
          Cancel
        </Button>
        <Button
          className="min-w-48 text-[13px]"
          disabled={!selected.length}
          onClick={() => {
            const channelMedia = Object.fromEntries(
              Object.entries(p.channelMedia ?? {}).filter(([name]) => selected.includes(name))
            )

            setDraft({
              ...p,
              channels: selected,
              channelMedia: Object.keys(channelMedia).length ? channelMedia : undefined
            })
            go(parent)
          }}
        >
          <Check />
          <span className="grow">
            Keep {selected.length} {selected.length === 1 ? "channel" : "channels"}
          </span>
        </Button>
      </div>
    </>
  )
}
