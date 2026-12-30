import { Button } from "@buildkitgg/shadcn/button"
import { Empty, EmptyHeader, EmptyTitle, EmptyDescription, EmptyMedia } from "@buildkitgg/shadcn/empty"
import type { LucideIcon } from "lucide-react"

type EmptyStateProps = {
  icon: LucideIcon
  title: string
  description: string
  action: string
  onClick: () => void
  disabled?: boolean
}

export function EmptyState({ icon: Icon, title, description, action, onClick, disabled }: EmptyStateProps) {
  return (
    <Empty className="motion-safe:animate-reveal">
      <EmptyHeader aria-live="polite" aria-atomic="true">
        <EmptyMedia variant="icon">
          <Icon />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      <Button variant="outline" disabled={disabled} onClick={onClick}>
        {action}
      </Button>
    </Empty>
  )
}
