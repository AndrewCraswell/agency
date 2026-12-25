import { Button } from "@buildkitgg/shadcn/button"
import { useOrganization } from "../context"

export function Navigation({ items }: { items: [string, string][] }) {
  const { id, go } = useOrganization()

  return (
    <nav className="flex gap-2 flex-wrap">
      {items.map(([key, label]) => (
        <Button key={key} variant={id === key ? "secondary" : "ghost"} onClick={() => go(key)}>
          {label}
        </Button>
      ))}
    </nav>
  )
}
