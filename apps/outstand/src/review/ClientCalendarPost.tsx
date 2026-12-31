import { Button } from "@buildkitgg/shadcn/button"
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@buildkitgg/shadcn/dialog"
import { ArrowRight, FileText, Type } from "lucide-react"
import type { Post } from "../domain/model"
import { Artwork } from "../ui/Artwork"
import { ClientDecisionDetails } from "./ClientDecisionDetails"
import { ClientStatus } from "./ClientStatus"

type CalendarPostProps = {
  post: Post
  time: string
  month: boolean
  channel?: string
  onReview?: () => void
}

export function ClientCalendarPost({ post, time, month, channel, onReview }: CalendarPostProps) {
  const Icon = post.format === "Article" ? FileText : Type
  const title = <b className="line-clamp-2 wrap-anywhere text-[15px] leading-5">{post.title}</b>
  const article = onReview ? "Article for review" : "Blog article"

  return (
    <article
      className={
        "relative grid grid-cols-1 min-w-0 gap-2 rounded-lg motion-safe:transition-colors max-lg:px-2 max-lg:py-3 max-lg:grid-cols-[4rem_minmax(0,1fr)] max-lg:items-center max-lg:gap-x-3 [&_[data-slot=badge]]:max-w-full [&_[data-slot=badge]]:whitespace-normal [&_[data-slot=badge]]:h-auto " +
        (month
          ? "border p-2"
          : "lg:[&_[data-slot=badge]]:mt-5 [&_[data-slot=badge]]:rounded-md [&_[data-slot=badge]]:min-h-6") +
        (!onReview ? " hover:bg-muted focus-within:ring-2 focus-within:ring-ring" : "")
      }
    >
      <div className="lg:hidden row-span-4 size-16">
        <Artwork post={post} cover />
      </div>
      {!month && post.asset && (
        <div className="hidden lg:grid aspect-[165/196] place-items-center overflow-hidden bg-muted rounded-lg mb-3">
          <Artwork post={post} cover />
        </div>
      )}
      {!month && !post.asset && (
        <div className="hidden lg:grid content-start gap-1 rounded-lg p-3 bg-secondary mb-3 min-h-[116px] [&_b]:text-[13px]">
          <Icon size={16} className="text-primary" />
          {title}
        </div>
      )}
      {month || post.asset ? title : <span className="lg:hidden">{title}</span>}
      <small>{post.format === "Article" ? article : time}</small>
      <ClientStatus post={post} channel={channel} />
      {onReview ? (
        <Button
          variant="secondary"
          aria-label={"Review " + post.title}
          className={month ? "w-full px-1" : "lg:mt-6 text-[13px] mx-1"}
          onClick={onReview}
        >
          <ArrowRight />
          <span className="grow">Review</span>
        </Button>
      ) : (
        <Dialog>
          <DialogTrigger
            render={
              <Button
                variant="ghost"
                className="absolute inset-0 w-full h-full hover:bg-transparent"
                aria-label={"View " + post.title}
              />
            }
          />
          <DialogContent className="sm:max-w-xl max-h-[85svh] overflow-auto">
            <DialogTitle className="pr-8 wrap-anywhere">{post.title}</DialogTitle>
            {post.asset && <Artwork post={post} large />}
            <ClientDecisionDetails post={post} />
          </DialogContent>
        </Dialog>
      )}
    </article>
  )
}
