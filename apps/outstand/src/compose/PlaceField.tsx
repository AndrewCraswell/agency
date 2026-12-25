import { Button } from "@buildkitgg/shadcn/button"
import { Command, CommandGroup, CommandInput, CommandItem, CommandList, CommandEmpty } from "@buildkitgg/shadcn/command"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { Popover, PopoverTrigger, PopoverContent } from "@buildkitgg/shadcn/popover"
import { MapPin, RotateCcw } from "lucide-react"
import { useId, useState } from "react"
import { useOrganization } from "../context"
import { hasVideo, locationKey, postLocation, supportsLocation } from "../domain/posts"
import { LookupStatus } from "./LookupStatus"
import { useComposeLookup } from "./useComposeLookup"

type Props = {
  label?: string
  channel: string
  variants: Record<string, string>
  onChange: (variants: Record<string, string>) => void
}

export function PlaceField({ label, channel, variants, onChange }: Props) {
  const { data, draft } = useOrganization()
  const id = useId()
  const [open, toggle] = useState(false)
  const [query, search] = useState("")
  const workspace = data.workspaces.find((c) => c.id === draft.workspaceId)
  const key = locationKey(channel)
  const shared = channel === "Shared"
  const instagram = channel === "Instagram" && variants.type !== "Story"
  const tiktok = channel === "TikTok" && hasVideo(draft, channel)

  const accounts = data.accounts.filter(
    (a) =>
      a.workspaceId === draft.workspaceId &&
      a.platform === "TikTok" &&
      ["Sample", "Connected"].includes(a.state) &&
      (!draft.accountIds?.length || draft.accountIds.includes(a.id))
  )

  const account = accounts.length === 1 ? accounts[0] : undefined

  const results = useComposeLookup(
    open && tiktok && account && query.trim().length >= 2
      ? {
          kind: "places",
          workspaceId: draft.workspaceId,
          accountId: account.id,
          query
        }
      : undefined
  )

  const places = [
    ...(workspace?.location ? [{ name: "Default location", value: workspace.location }] : []),
    ...(workspace?.savedLocations ?? [])
  ]

  const current = postLocation({ ...draft, variants }, channel, workspace)

  const recent = new Set(
    data.posts
      .filter((post) => post.id !== draft.id && post.workspaceId === draft.workspaceId)
      .map((post) => postLocation(post, channel))
      .filter((value) => value && !places.some((place) => place.value === value))
  )

  const idKey = channel === "Instagram" ? "instagramPageId" : "tiktokPlaceId"

  if (!supportsLocation(channel)) {
    return <p className="text-muted-foreground text-[13px]">Location tags aren’t supported on {channel}.</p>
  }

  function select(value?: string, placeId?: string) {
    const next = { ...variants }

    if (value === undefined) {
      delete next[key]
    } else {
      next[key] = value
    }

    if (channel === "Instagram" || channel === "TikTok") {
      if (placeId && account) {
        next[idKey] = placeId
        next.tiktokAccountId = account.id
      } else {
        delete next[idKey]

        if (channel === "TikTok") {
          delete next.tiktokAccountId
        }
      }
    }

    onChange(next)
    toggle(false)
    search("")
  }

  return (
    <div className={label ? "grid gap-4" : "grid gap-2"}>
      <div className="flex justify-between items-center">
        <Label htmlFor={id}>{label ?? (shared ? "Location" : channel + " location")}</Label>
        {variants[key] !== undefined && (
          <Button size="sm" variant="link" className="h-6 text-xs px-0" onClick={() => select()}>
            <RotateCcw />
            {shared ? "Use brand location" : "Use shared location"}
          </Button>
        )}
      </div>
      <div className="relative">
        <Input
          id={id}
          className="pr-12 h-10"
          value={current}
          maxLength={250}
          onChange={(e) => select(e.target.value)}
          placeholder="Enter a location"
        />
        <Popover
          open={open}
          onOpenChange={(next) => {
            toggle(next)

            if (!next) {
              search("")
            }
          }}
        >
          <PopoverTrigger
            render={
              <Button
                aria-label="Search locations"
                title="Search locations"
                variant="ghost"
                size="icon"
                className="absolute right-1 top-0.5"
              />
            }
          >
            <MapPin />
          </PopoverTrigger>
          <PopoverContent className="w-[350px] max-w-[calc(100vw-2rem)] p-1 gap-2" align="end">
            <Command label="Search locations">
              <CommandInput
                aria-label="Search locations"
                placeholder={tiktok && account ? "Search TikTok and saved places" : "Search locations"}
                maxLength={120}
                value={query}
                onValueChange={search}
              />
              <CommandList>
                {!results.loading && !results.issue && (
                  <CommandEmpty>No matches. Enter a location in the post.</CommandEmpty>
                )}
                {results.value?.kind === "places" && results.value.places.length > 0 && (
                  <CommandGroup heading="TikTok">
                    {results.value.places.map(({ id, name, address }) => (
                      <CommandItem
                        key={id}
                        value={id}
                        keywords={[query, name, address]}
                        onSelect={() => select(name, id)}
                      >
                        <MapPin />
                        <span className="grid gap-1">
                          {name}
                          <small className="break-words">{address}</small>
                        </span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                )}
                <CommandGroup heading={workspace?.name}>
                  {places.map(({ name, value }, i) => (
                    <CommandItem key={i} value={name + " " + value} onSelect={() => select(value)}>
                      <MapPin />
                      <span className="grid gap-1">
                        {name}
                        <small className="break-words">{value}</small>
                      </span>
                    </CommandItem>
                  ))}
                </CommandGroup>
                {recent.size > 0 && (
                  <CommandGroup heading="Recent posts">
                    {Array.from(recent)
                      .slice(0, 30)
                      .map((value) => (
                        <CommandItem key={value} value={value} onSelect={() => select(value)}>
                          <MapPin />
                          {value}
                        </CommandItem>
                      ))}
                  </CommandGroup>
                )}
              </CommandList>
            </Command>
            <LookupStatus result={results} pending="Searching TikTok…" />
            {instagram && (
              <Label className="grid gap-2 p-2 border-t">
                Facebook Page ID
                <Input
                  inputMode="numeric"
                  maxLength={32}
                  value={variants.instagramPageId ?? ""}
                  disabled={!current.trim()}
                  onChange={(e) => onChange({ ...variants, [key]: current, instagramPageId: e.target.value.trim() })}
                />
                <small>Choose a location, then add its Page ID to tag it on Instagram.</small>
              </Label>
            )}
          </PopoverContent>
        </Popover>
      </div>
      {instagram && variants.instagramPageId && <small>Instagram will tag page {variants.instagramPageId}.</small>}
      {tiktok && account && !variants.tiktokPlaceId && <small>Search TikTok to tag a place in your video.</small>}
      {tiktok && account && variants.tiktokPlaceId && <small>Tagged on TikTok</small>}
      {tiktok && !account && <small>Choose one connected TikTok account to search places.</small>}
    </div>
  )
}
