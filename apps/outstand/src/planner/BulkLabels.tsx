import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@buildkitgg/shadcn/popover"
import { X } from "lucide-react"
import { useState } from "react"
import { useOrganization } from "../context"
import type { Post } from "../domain/model"

type BulkLabelsProps = {
  posts: Post[]
  disabled: boolean
  onChange: (label: string, remove: boolean) => void
}

export function BulkLabels({ posts, disabled, onChange }: BulkLabelsProps) {
  const { posts: scope } = useOrganization()
  const [value, setValue] = useState("")
  const [open, setOpen] = useState(false)
  const current = [...new Set(posts.flatMap((p) => p.labels ?? []))]
  const labels = [...new Set(scope.flatMap((p) => p.labels ?? []))]
  const query = value.trim().toLowerCase()
  const label = labels.find((item) => item.toLowerCase() === query) ?? value.trim()

  const suggestions = labels
    .filter((item) => item.toLowerCase().includes(query) && posts.some((p) => !p.labels?.includes(item)))
    .slice(0, 8)

  const full = posts.some((p) => (p.labels?.length ?? 0) >= 40 && !p.labels?.includes(label))

  function apply(name: string, remove = false) {
    onChange(name, remove)
    setOpen(false)
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        setValue("")
      }}
    >
      <PopoverTrigger render={<Button variant="ghost" disabled={disabled} />}>Add label</PopoverTrigger>
      <PopoverContent side="top" sideOffset={12} className="w-80">
        <PopoverTitle>Manage labels</PopoverTitle>
        {current.length > 0 && (
          <div className="flex flex-wrap gap-1 max-h-32 overflow-y-auto">
            <small className="w-full">On selected posts</small>
            {current.map((item) => (
              <Button
                key={item}
                variant="secondary"
                size="sm"
                className="max-w-full"
                aria-label={"Remove " + item + " from selected posts"}
                onClick={() => apply(item, true)}
              >
                <span className="truncate">{item}</span>
                <X />
              </Button>
            ))}
          </div>
        )}
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()

            if (label && !full) {
              apply(label)
            }
          }}
        >
          <Input
            aria-label="Find or create a label"
            placeholder="Find or create a label"
            maxLength={150}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <Button type="submit" disabled={!label || full || posts.every((p) => p.labels?.includes(label))}>
            Add
          </Button>
        </form>
        {full && <small role="alert">A post has 40 labels. Remove one first.</small>}
        {suggestions.length > 0 && (
          <div className="flex flex-wrap gap-1">
            <small className="w-full">{posts.length === 1 ? "Other labels" : "Add to all selected posts"}</small>
            {suggestions.map((item) => (
              <Button
                key={item}
                size="sm"
                variant="outline"
                className="max-w-full"
                disabled={posts.some((p) => (p.labels?.length ?? 0) >= 40 && !p.labels?.includes(item))}
                onClick={() => apply(item)}
              >
                <span className="truncate">{item}</span>
              </Button>
            ))}
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
