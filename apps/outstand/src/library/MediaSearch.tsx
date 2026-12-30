import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { Search, X } from "lucide-react"

export function MediaSearch({
  query,
  change,
  count
}: {
  query: string
  change: (query: string) => void
  count: number
}) {
  return (
    <div className="flex gap-2 items-center relative">
      <Search aria-hidden className="size-4 absolute left-3 text-muted-foreground" />
      <Input
        type="search"
        className="pl-9"
        placeholder="Search by name, folder or tag"
        aria-label="Find media"
        value={query}
        onChange={(event) => change(event.target.value)}
      />
      <small className="shrink-0" aria-live="polite">
        {count === 1 ? "1 file" : count + " files"}
      </small>
      {query && (
        <Button variant="ghost" size="icon-sm" aria-label="Clear media search" onClick={() => change("")}>
          <X />
        </Button>
      )}
    </div>
  )
}
