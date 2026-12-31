import { Skeleton } from "@buildkitgg/shadcn/skeleton"
import { CloudOff } from "lucide-react"
import { EmptyState } from "../ui/EmptyState"

export function LoadingWorkspace() {
  return (
    <main
      className="min-h-svh grid md:grid-cols-[var(--sidebar-width)_1fr]"
      aria-busy="true"
      aria-label="Loading workspace"
    >
      <aside aria-hidden className="hidden md:grid auto-rows-min gap-4 bg-sidebar border-r p-4">
        <Skeleton className="h-8 w-28" />
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-5 w-3/4" />
        ))}
      </aside>
      <div>
        <div aria-hidden className="flex h-16 items-center justify-between border-b px-6">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="hidden h-9 w-64 sm:block" />
        </div>
        <LoadingContent />
      </div>
    </main>
  )
}

export function LoadingContent() {
  return (
    <section data-slot="content-placeholder" aria-busy="true" className="grid gap-5 p-5 lg:px-9">
      <output className="sr-only">Loading workspace…</output>
      <Skeleton className="h-24" />
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="size-10" />
          <Skeleton className="h-5 w-1/3" />
          <Skeleton className="h-5 w-1/5 ml-auto" />
        </div>
      ))}
    </section>
  )
}

type WorkspaceUnavailableProps = { onRetry: () => void }

export function WorkspaceUnavailable({ onRetry }: WorkspaceUnavailableProps) {
  return (
    <main className="grid min-h-svh place-items-center px-4">
      <div role="alert">
        <EmptyState
          icon={CloudOff}
          title="Couldn’t load your workspace"
          description="Check your connection and try again."
          action="Try again"
          onClick={onRetry}
        />
      </div>
    </main>
  )
}
