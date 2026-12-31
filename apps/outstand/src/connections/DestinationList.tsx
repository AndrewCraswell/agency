import { Badge } from "@buildkitgg/shadcn/badge"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { CircleCheck, Store, Building2 } from "lucide-react"
import { useState } from "react"
import type { z } from "zod"
import type { option } from "../domain/connections"

type DestinationListProps = {
  options: z.infer<typeof option>[]
  ids: string[]
  choose: (ids: string[]) => void
  busy?: boolean
  locations?: boolean
}

export function DestinationList({ options, ids, choose, busy, locations }: DestinationListProps) {
  const Icon = locations ? Store : Building2

  const [query, search] = useState("")
  const searchable = options.length > 6

  const items = searchable
    ? options.filter((item) => [item.name, item.detail].join(" ").toLowerCase().includes(query.trim().toLowerCase()))
    : options

  return (
    <>
      {searchable && (
        <Input
          type="search"
          aria-label="Find an account or location"
          placeholder="Search by name or location"
          value={query}
          onKeyDown={(event) => {
            if (event.key === "Escape" && query) {
              event.preventDefault()
              event.stopPropagation()
              search("")
            }
          }}
          onChange={(e) => search(e.target.value)}
        />
      )}
      <fieldset
        aria-label={locations ? "Business locations" : "Accounts to connect"}
        className="max-h-[312px] overflow-y-auto rounded-lg border divide-y"
      >
        {!items.length && (
          <output className="block p-4 text-muted-foreground">No matches. Try a different name or location.</output>
        )}
        {items.map((o) => (
          <Label
            key={o.id}
            className="flex min-h-[58px] cursor-pointer gap-3 px-3 py-2.5 has-focus-visible:ring-2 has-focus-visible:ring-inset has-focus-visible:ring-ring has-disabled:cursor-default motion-safe:transition-colors data-[selected=true]:bg-secondary hover:bg-accent"
            data-selected={ids.includes(o.id)}
          >
            <Checkbox
              checked={o.connected || ids.includes(o.id)}
              disabled={busy || !!o.connected || (!ids.includes(o.id) && ids.length >= 25)}
              onCheckedChange={(v) => choose(v ? [...ids, o.id] : ids.filter((id) => id !== o.id))}
            />
            <span className="grid size-8 shrink-0 place-items-center rounded-md bg-background border">
              <Icon className="size-4" aria-hidden />
            </span>
            <span className="grid grow min-w-0 gap-0.5 wrap-anywhere">
              <span className="text-[13px] font-semibold">{o.name}</span>
              {o.detail && <span className="text-xs text-muted-foreground font-normal">{o.detail}</span>}
            </span>
            {o.connected && (
              <Badge variant="outline">
                <CircleCheck className="text-primary" />
                Connected
              </Badge>
            )}
          </Label>
        ))}
      </fieldset>
      {ids.length >= 25 && <small aria-live="polite">You can connect up to 25 accounts at once.</small>}
    </>
  )
}
