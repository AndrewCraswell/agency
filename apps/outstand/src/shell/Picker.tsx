import { Button } from "@buildkitgg/shadcn/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@buildkitgg/shadcn/dialog"
import { NotebookText, Type, MessageSquare, ArrowRight, PanelsTopLeft, StickyNote } from "lucide-react"
import { useRef } from "react"
import { useOrganization } from "../context"
import type { SurfaceVisibility } from "../ui/useSurface"
import { LocalDrafts } from "./LocalDrafts"
import { SearchPalette } from "./SearchPalette"

export function Picker({
  panel,
  close,
  visibility
}: {
  panel: string
  close: () => void
  visibility: SurfaceVisibility
}) {
  const { workspace, create, go, settings } = useOrganization()
  const heading = useRef<HTMLHeadingElement>(null)

  if (panel === "search") {
    return <SearchPalette close={close} visibility={visibility} />
  }

  const format = [
    {
      title: "Social post",
      sub: "Write text or add photos or video.",
      icon: MessageSquare,
      action: () => create("Social")
    },
    {
      title: "Blog article",
      sub: "Write and review a longer piece for your website.",
      icon: NotebookText,
      action: () => create("Article")
    },
    {
      title: "Start from a template",
      sub: "Reuse a format from this client’s brand kit.",
      icon: PanelsTopLeft,
      action: () => go("10.06")
    },
    {
      title: "Day note",
      sub: "Save an idea or reminder on the calendar.",
      icon: StickyNote,
      action: () => {
        settings("editNote", "")
        go("02.10")
      }
    }
  ]

  return (
    <Dialog
      {...visibility}
      onOpenChange={(v) => {
        if (!v) {
          close()
        }
      }}
    >
      <DialogContent
        initialFocus={heading}
        className="sm:max-w-[642px] sm:min-h-[min(568px,90svh)] max-h-[90svh] overflow-auto p-5 sm:px-[29px] sm:pt-[26px] sm:pb-7 gap-[18px] content-start"
      >
        <DialogHeader>
          <DialogTitle ref={heading} tabIndex={-1} className="text-2xl font-bold tracking-[-0.22px] outline-none">
            What are you making?
          </DialogTitle>
        </DialogHeader>

        <>
          <div className="flex items-center justify-between -mt-1.5 h-8">
            <small>{workspace?.name}</small>
            <Button variant="ghost" size="sm" className="text-primary text-[13px]" onClick={() => create("Text")}>
              <Type /> Text post
            </Button>
          </div>
          <LocalDrafts />
          {format.map(({ title, sub, icon: Icon, action }) => (
            <Button
              key={title}
              aria-label={title}
              variant="outline"
              className="group/format justify-start gap-3.5 min-h-[87px] h-auto py-3 px-4 sm:pr-8 rounded-xl shadow-none whitespace-normal hover:border-primary/40"
              onClick={action}
            >
              <span className="size-[38px] shrink-0 grid place-items-center rounded-lg bg-secondary text-secondary-foreground">
                <Icon />
              </span>
              <span className="text-left grow grid gap-1">
                {title}
                <small className="font-normal text-[13px]">{sub}</small>
              </span>
              <ArrowRight className="text-muted-foreground motion-safe:transition-transform motion-safe:group-hover/format:translate-x-1 motion-safe:group-focus-visible/format:translate-x-1" />
            </Button>
          ))}
        </>
      </DialogContent>
    </Dialog>
  )
}
