import { Button } from "@buildkitgg/shadcn/button"
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@buildkitgg/shadcn/popover"
import { ListFilter } from "lucide-react"
import { useRef, useState } from "react"
import { useOrganization } from "../context"
import { Choice } from "../ui/Choice"
import type { ConversationFilter } from "./filters"
import { sentiments, kinds } from "./filters"

type ConversationFiltersProps = {
  filter: ConversationFilter
  channels: string[]
  count: (filter: ConversationFilter) => number
  onApply: (filter: ConversationFilter) => void
}

export function ConversationFilters({ filter, channels, count, onApply }: ConversationFiltersProps) {
  const { id, queries } = useOrganization()
  const [open, setOpen] = useState(id === "08.04")
  const [draft, setDraft] = useState(id === "08.04" ? { ...filter, sentiment: "Negative" } : filter)
  const heading = useRef<HTMLHeadingElement>(null)
  const total = count(draft)

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setDraft(filter)
        }

        setOpen(next)
      }}
    >
      <PopoverTrigger
        render={
          <Button
            aria-label="Conversation filters"
            className="size-[34px] mr-1 shadow-none text-muted-foreground"
            size="icon-sm"
            variant="outline"
          />
        }
      >
        <ListFilter />
      </PopoverTrigger>
      <PopoverContent
        initialFocus={heading}
        align="center"
        alignOffset={24}
        sideOffset={23}
        className="w-[360px] max-w-[calc(100vw-2rem)] gap-[22px] px-[17px] pt-5 pb-[38px] max-h-[var(--available-height)] overflow-auto rounded-2xl shadow-xl [&_select]:w-full [&_select]:h-10 [&_[data-slot=native-select-wrapper]]:w-full"
      >
        <PopoverTitle ref={heading} tabIndex={-1} className="outline-none text-lg font-semibold mb-2">
          Filter conversations
        </PopoverTitle>
        {queries.workspaces.length > 1 && (
          <div className="grid gap-1.5">
            <h3 className="text-[13px]">Workspace</h3>
            <Choice
              label="Filter by workspace"
              options={["All workspaces", ...queries.workspaces.map((c) => c.name)]}
              value={draft.sender}
              onChange={(sender) => setDraft({ ...draft, sender })}
            />
          </div>
        )}
        <div className="grid gap-1.5">
          <h3 className="text-[13px]">Account</h3>
          <Choice
            label="Filter by account"
            options={channels}
            value={draft.channel}
            onChange={(channel) => setDraft({ ...draft, channel })}
          />
        </div>
        <div className="grid gap-1.5">
          <h3 className="text-[13px]">Type</h3>
          <Choice
            label="Filter by type"
            options={kinds}
            value={draft.kind}
            onChange={(kind) => setDraft({ ...draft, kind })}
          />
        </div>
        <div className="grid gap-1.5">
          <h3 className="text-[13px]">Sentiment</h3>
          <Choice
            label="Filter by sentiment"
            options={sentiments}
            value={draft.sentiment}
            onChange={(sentiment) => setDraft({ ...draft, sentiment })}
          />
        </div>
        <Button
          className="mt-10 shrink-0 text-[13px]"
          onClick={() => {
            onApply(draft)
            setOpen(false)
          }}
        >
          Show {total} {total === 1 ? "conversation" : "conversations"}
        </Button>
      </PopoverContent>
    </Popover>
  )
}
