import { Button } from "@buildkitgg/shadcn/button"
import { ScrollArea } from "@buildkitgg/shadcn/scroll-area"
import { useOrganization } from "../context"
import { Artwork } from "../ui/Artwork"
import { Status } from "../ui/Status"

export function PausePublishing({ parent }: { parent: string }) {
  const { account, data, workspace, go, settings, posts } = useOrganization()
  const paused = data.preferences["paused-" + workspace.id] === "yes"

  const scheduled = posts.filter((v) => v.status === "Scheduled" && v.workspaceId === workspace.id)

  if (account.session?.access === "Contributor") {
    return null
  }

  return (
    <>
      <p className="text-muted-foreground text-[15px] mt-1">
        {scheduled.length} scheduled {scheduled.length === 1 ? "post" : "posts"}{" "}
        {paused ? "will return to the plan" : "will stay on hold"}. Posts that are already live won’t change.
      </p>
      <ScrollArea
        aria-label="Upcoming posts"
        className="min-h-0 mt-2 [&_[data-slot=scroll-area-viewport]]:max-h-[248px]"
      >
        {scheduled.map((v) => (
          <div key={v.id} className="h-[82px] flex gap-3.5 items-center pr-5">
            <span className="size-12 shrink-0">
              <Artwork post={v} cover />
            </span>
            <div className="grow min-w-0 grid gap-2">
              <b className="truncate">{v.title}</b>
              <small>{workspace.name}</small>
            </div>
            <span className="[&_[data-slot=badge]]:rounded-md [&_[data-slot=badge]]:h-[25px]">
              <Status post={v} />
            </span>
          </div>
        ))}
      </ScrollArea>
      <div className="mt-auto flex gap-3 justify-end border-t pt-[22px] [&>button]:text-[13px]">
        <Button variant="outline" className="w-[86px]" onClick={() => go(parent)}>
          Cancel
        </Button>
        <Button
          className="w-40"
          onClick={() => {
            settings("paused-" + workspace.id, paused ? "no" : "yes")
            go(parent)
          }}
        >
          {paused ? "Resume publishing" : "Pause publishing"}
        </Button>
      </div>
    </>
  )
}
