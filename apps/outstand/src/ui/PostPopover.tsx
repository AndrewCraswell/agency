import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Popover, PopoverTrigger, PopoverContent, PopoverTitle } from "@buildkitgg/shadcn/popover"
import {
  ArrowUpRight,
  BookOpen,
  Type,
  Pencil,
  MessagesSquare,
  X,
  Clock,
  ArrowLeft,
  ArrowRight,
  Image
} from "lucide-react"
import { useRef, useState, type ReactElement } from "react"
import { canEditPost } from "../compose/usePostAccess"
import { useOrganization } from "../context"
import type { Post } from "../domain/model"
import { canOpen } from "../organization/access"
import { Artwork } from "./Artwork"
import { Face } from "./Face"
import { statusColor } from "./Status"

type PostPopoverProps = {
  post: Post
  trigger: ReactElement
  initial?: boolean
  calendar?: {
    open: boolean
    onOpenChange: (open: boolean) => void
    onBrowse?: (direction: -1 | 1) => void
  }
}

export function PostPopover({ post, initial = false, trigger, calendar }: PostPopoverProps) {
  const { nameOf, edit, account } = useOrganization()
  const editable = canEditPost(account.session, post.status)
  const scheduling = editable && canOpen("06.01", account.session)

  const [localOpen, setLocalOpen] = useState(initial)
  const content = useRef<HTMLDivElement>(null)
  const open = calendar?.open ?? localOpen
  const setOpen = calendar?.onOpenChange ?? setLocalOpen
  const browse = calendar?.onBrowse
  const today = !calendar
  const article = post.format === "Article"
  const columns = today ? "grid-cols-[1fr_1.06fr]" : "grid-cols-2"

  const previewGap = article ? 28 : 65
  const tint = article ? "bg-[#fbeddb] text-amber-800" : "bg-secondary text-secondary-foreground"
  const Icon = { Article: BookOpen, Text: Type, Social: Image }[post.format]
  const channel = post.channels[0]
  const accountInfo = article ? post.variants.category : post.variants.accountType
  const words = post.body.match(/\S+/g)?.length ?? 0
  const author = post.variants.author ? " by " + post.variants.author : ""
  const attachment = post.asset ? "With attachment" : "No attachment"

  const meta = article
    ? "Article" + author + "   /   " + words + (words === 1 ? " word" : " words")
    : post.format + " post   /   " + attachment

  const scheduled = new Date(post.date)

  const date = post.date
    ? scheduled.toLocaleDateString("en-US", { weekday: today ? undefined : "short", month: "short", day: "numeric" }) +
      " at " +
      scheduled
        .toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: scheduled.getMinutes() ? "2-digit" : undefined,
          timeZoneName: "longGeneric"
        })
        .replace(/ Time$/, "")
    : "Unscheduled"

  const status = (
    <Badge
      variant="secondary"
      className={
        "min-w-[90px] h-6 rounded-md " +
        (calendar && post.status === "Scheduled" ? "bg-secondary text-secondary-foreground" : statusColor[post.status])
      }
    >
      {post.status}
    </Badge>
  )

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={trigger} />
      <PopoverContent
        side={today ? "top" : "right"}
        align={today ? "center" : "start"}
        alignOffset={today ? 0 : -7}
        sideOffset={today ? previewGap : ({ anchor }) => (anchor.width < 128 ? 14 : 16)}
        ref={content}
        initialFocus={today ? false : content}
        tabIndex={today ? undefined : -1}
        onKeyDown={(event) => {
          if (!browse || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) {
            return
          }

          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault()
            event.stopPropagation()
            browse(event.key === "ArrowLeft" ? -1 : 1)
          }
        }}
        className={
          "w-[392px] min-[1281px]:w-[432px] p-0 gap-0 overflow-x-hidden overflow-y-auto max-h-[calc(100svh-24px)] shadow-xl rounded-2xl"
        }
      >
        <div
          className={
            "flex items-center gap-3 " +
            (today ? "h-[65px] px-5 " + tint : "h-[63px] shrink-0 px-5 bg-[#133930] text-white")
          }
        >
          {today ? (
            <>
              <Icon size={20} />
              <div className="grow text-foreground min-w-0">
                <strong className="block text-[15px] font-semibold truncate">{nameOf(post.workspaceId)}</strong>
                <p className="truncate whitespace-pre text-[13px] text-muted-foreground">
                  {post.channels.join(", ")}
                  {accountInfo && "   /   " + accountInfo}
                </p>
              </div>
            </>
          ) : (
            <>
              <Face name={nameOf(post.workspaceId)} />
              <strong className="grow truncate text-lg font-semibold">{nameOf(post.workspaceId)}</strong>
            </>
          )}
          <Button variant="ghost" size="icon-xs" aria-label="Close preview" onClick={() => setOpen(false)}>
            <X />
          </Button>
        </div>
        <div
          className={
            today
              ? "flex flex-col px-[21px] pt-6 pb-[25px] min-h-[390px]"
              : "flex flex-col px-5 py-[22px] min-h-[354px] min-[1281px]:pt-5 min-[1281px]:pb-4 min-[1281px]:min-h-[378px]"
          }
        >
          <div className="flex items-start justify-between gap-3">
            <PopoverTitle
              className={
                (article ? "font-serif " : "") +
                (today
                  ? "text-[22px] leading-7 font-semibold line-clamp-2 " +
                    (article ? "text-amber-950 dark:text-amber-100" : "")
                  : "text-[21px] leading-7 font-semibold line-clamp-2")
              }
            >
              {post.title}
            </PopoverTitle>
            {calendar && status}
          </div>
          {today ? (
            <p className="mt-3 text-[13px] text-muted-foreground whitespace-pre-wrap">{meta}</p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground mt-1.5">{date}</p>
              <div className="flex items-center gap-2.5 mt-6 mb-4 max-[1281px]:mt-[26px] max-[1281px]:mb-[18px] text-sm font-semibold">
                <Icon
                  size={17}
                  className="shrink-0 text-primary"
                  aria-label={article ? "Blog article" : post.format + " post"}
                />
                <span className="truncate">{new Intl.ListFormat("en-US").format(post.channels)}</span>
              </div>
            </>
          )}
          {post.asset && (
            <div className="h-36 overflow-hidden rounded-lg mb-3">
              <Artwork post={post} cover />
            </div>
          )}
          <p
            className={
              today
                ? "line-clamp-4 mt-[23px] text-base leading-[21px] whitespace-pre-line"
                : "line-clamp-4 whitespace-pre-line text-[15px] leading-5 mb-4"
            }
          >
            {post.body}
          </p>
          {today && editable && (
            <Button
              variant="link"
              className="self-start px-0 mt-auto pt-3 pb-2 h-10"
              onClick={() => edit(post, article ? "04.04" : "03.12")}
            >
              {article ? "Read full article" : "View " + (channel || "channel") + " preview"}{" "}
              <ArrowUpRight className="size-3.5" />
            </Button>
          )}
          {today && (
            <div className={"flex gap-4 items-center border-t py-5 mb-[17px] " + (editable ? "mt-2" : "mt-auto")}>
              {status}
              <span className="text-sm text-muted-foreground">{date}</span>
            </div>
          )}
          <div
            className={
              "grid gap-3 [&_button]:relative [&_button]:shadow-none [&_button]:text-[13px] [&_button_svg]:absolute [&_button_svg]:left-3 " +
              (today ? "" : "mt-auto pt-5 border-t ") +
              (scheduling ? columns : "grid-cols-1")
            }
          >
            {scheduling &&
              (today && post.status === "In review" ? (
                <Button variant="outline" onClick={() => edit(post, "07.02")}>
                  <MessagesSquare />
                  Open review
                </Button>
              ) : (
                <Button variant="outline" onClick={() => edit(post, "06.01")}>
                  <Clock />
                  Change time
                </Button>
              ))}
            {today && editable ? (
              <Button onClick={() => edit(post)}>
                <Pencil />
                {article ? "Edit article" : "Edit post"}
              </Button>
            ) : (
              <Button onClick={() => edit(post, "02.09")}>
                <ArrowRight />
                Open post
              </Button>
            )}
          </div>
          {calendar && (
            <div className="flex items-center mt-5 min-h-6 text-muted-foreground text-xs">
              {browse && (
                <>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    className="-ml-1.5"
                    aria-label="Previous post"
                    aria-keyshortcuts="ArrowLeft"
                    onClick={() => browse(-1)}
                  >
                    <ArrowLeft />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label="Next post"
                    aria-keyshortcuts="ArrowRight"
                    onClick={() => browse(1)}
                  >
                    <ArrowRight />
                  </Button>
                  <span className="ml-1">Browse posts</span>
                </>
              )}
              <span className="ml-auto mr-6">
                Esc<span className="ml-3">Close</span>
              </span>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
