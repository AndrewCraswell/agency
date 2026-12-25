import { CommandItem, CommandShortcut } from "@buildkitgg/shadcn/command"
import { CornerDownLeft, type LucideIcon } from "lucide-react"

export type Result = {
  id: string
  icon: LucideIcon
  title: string
  subtitle: string
  run: () => void
}

type SearchResultProps = { item: Result }

export function SearchResult({ item }: SearchResultProps) {
  const { icon: Icon, id, title, subtitle, run } = item

  return (
    <CommandItem
      className="h-[68px] gap-3.5 px-[13px] mb-[3px] last:mb-0 data-selected:bg-secondary data-selected:[&_svg]:text-primary [&_svg]:text-primary [&_[data-slot=command-shortcut]_svg]:text-muted-foreground"
      value={id}
      onSelect={run}
    >
      <span className="grid size-[38px] shrink-0 rounded-lg bg-secondary text-primary place-items-center">
        <Icon />
      </span>
      <span className="min-w-0 grid gap-1">
        <span className="font-semibold truncate">{title}</span>
        <small className="truncate text-[13px]">{subtitle}</small>
      </span>
      <CommandShortcut className="mr-4">
        <CornerDownLeft />
      </CommandShortcut>
    </CommandItem>
  )
}
