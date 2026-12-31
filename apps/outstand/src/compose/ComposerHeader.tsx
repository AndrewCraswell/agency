import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { Popover, PopoverContent, PopoverTrigger, PopoverTitle } from "@buildkitgg/shadcn/popover"
import { ArrowLeft, CalendarClock, ChevronRight, CloudCheck, History, MessageSquare, Save, Send } from "lucide-react"
import { canPublishNow } from "../application/immediate"
import { useOrganization } from "../context"
import { reviewError } from "../domain/posts"
import { Face } from "../ui/Face"
import { Status } from "../ui/Status"
import { useDraftStatus } from "./usePostAccess"

export function ComposerHeader() {
  const { back, draft, data, id, nameOf, edit, setDraft, save } = useOrganization()
  const { clean, contributor, afterSubmission, recovery } = useDraftStatus()
  const direct = import.meta.env.DEV && !contributor && canPublishNow(data, draft)
  const brand = nameOf(draft.workspaceId)
  const date = draft.date && new Date(draft.date)

  const timeLabel = date
    ? date.toLocaleDateString("en-US", { month: "short", day: "numeric" }) +
      " at " +
      date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
    : "Pick a time"

  const notes = draft.notes.concat((draft.comments ?? []).map((c) => c.author + " / " + c.text))

  return (
    <header className="flex flex-wrap gap-2 min-[1150px]:gap-2.5 min-[1281px]:gap-3 pl-[18px] pr-4 min-[1281px]:px-6 min-h-[66px] [&_button[data-size=icon]]:size-[34px] [&_button]:shadow-none min-[1281px]:min-h-[77px] py-3 items-center border-b">
      <Button aria-label="Back" variant="outline" size="icon" onClick={() => (id === "03.12" ? edit(draft) : back())}>
        <ArrowLeft />
      </Button>
      <div className="hidden md:flex gap-3 items-center ml-2 min-[1281px]:ml-2.5 min-[1281px]:[&>span]:size-9 min-[1281px]:[&>span_svg]:size-5">
        <Face large name={brand} />
        <b className="max-w-36 truncate font-semibold min-[1281px]:text-[15px]">{brand}</b>
        <ChevronRight className="ml-3 text-muted-foreground" size={14} />
      </div>
      <Input
        aria-label="Title"
        placeholder="Post title"
        maxLength={150}
        className="flex-1 min-w-28 min-[1150px]:flex-initial w-[262px] border-transparent shadow-none px-1 font-semibold md:text-[15px] hover:border-input"
        value={draft.title}
        onChange={(e) => setDraft({ ...draft, title: e.target.value })}
      />
      <div className="hidden min-[1281px]:block [&_[data-slot=badge]]:h-[25px] [&_[data-slot=badge]]:rounded-md">
        <Status post={draft} />
      </div>
      <div className="grow max-[1149px]:hidden" />
      <Button
        variant={clean ? "ghost" : "outline"}
        aria-label="Save draft"
        disabled={clean || recovery?.busy || recovery?.conflict || recovery?.offline}
        title="Save as draft"
        className="text-[13px] min-[1281px]:mr-3 disabled:opacity-100 disabled:text-xs max-[1281px]:disabled:text-xs"
        onClick={() => save({ ...draft, status: "Draft" })}
      >
        {clean ? (
          <>
            <CloudCheck className="text-primary" />
            <span className="text-muted-foreground">Saved</span>
          </>
        ) : (
          <>
            <Save />
            {recovery?.busy ? "Saving…" : "Save draft"}
          </>
        )}
      </Button>
      {!contributor && (
        <>
          <Button aria-label="History" variant="outline" size="icon" onClick={() => edit(draft, "07.04")}>
            <History />
          </Button>
          <Popover>
            <PopoverTrigger render={<Button variant="outline" size="icon" aria-label="Comments" />}>
              <MessageSquare />
            </PopoverTrigger>
            <PopoverContent align="end" className="max-h-96 overflow-y-auto">
              <PopoverTitle>Comments</PopoverTitle>
              {notes.length ? (
                notes.map((note, i) => (
                  <p key={i} className="border-t pt-3 whitespace-pre-wrap wrap-anywhere">
                    {note}
                  </p>
                ))
              ) : (
                <p>No comments yet.</p>
              )}
            </PopoverContent>
          </Popover>
          <Button
            aria-label="Schedule time"
            variant="outline"
            className="w-[193px] min-[1281px]:w-[215px] min-[1281px]:ml-1 text-[13px] font-semibold min-[1281px]:h-[38px]"
            onClick={() => edit(draft, "06.01")}
          >
            <CalendarClock />
            <span className="grow">{direct ? "Now" : timeLabel}</span>
          </Button>
        </>
      )}
      <Button
        className="w-[186px] text-[13px] font-semibold min-[1281px]:h-[38px]"
        disabled={!!reviewError(draft)}
        onClick={() =>
          contributor
            ? save({ ...draft, status: "In review" }, afterSubmission)
            : edit(draft, direct ? "06.02" : "06.03")
        }
      >
        <Send />
        <span className="grow">{direct ? "Publish now" : "Send for review"}</span>
      </Button>
    </header>
  )
}
