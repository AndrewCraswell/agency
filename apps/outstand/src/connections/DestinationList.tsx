import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Label } from "@buildkitgg/shadcn/label"
import type { z } from "zod"
import type { option } from "../domain/connections"

type DestinationListProps = {
  options: z.infer<typeof option>[]
  ids: string[]
  choose: (ids: string[]) => void
  busy?: boolean
}

export function DestinationList({ options, ids, choose, busy }: DestinationListProps) {
  return (
    <div className="max-h-[312px] overflow-y-auto px-1 -mx-1">
      {options.map((o) => (
        <Label
          key={o.id}
          className="grid grid-cols-[1rem_minmax(0,1.5fr)_minmax(0,1fr)] gap-6 min-h-[73px] py-3 cursor-pointer"
        >
          <Checkbox
            checked={o.connected || ids.includes(o.id)}
            disabled={busy || !!o.connected || (!ids.includes(o.id) && ids.length >= 25)}
            onCheckedChange={(v) => choose(v ? [...ids, o.id] : ids.filter((id) => id !== o.id))}
          />
          <span className="wrap-anywhere text-[15px]">{o.name}</span>
          <small className="wrap-anywhere">{o.connected ? "Connected" : o.detail}</small>
        </Label>
      ))}
    </div>
  )
}
