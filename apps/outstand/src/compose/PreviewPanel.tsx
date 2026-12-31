import { Button } from "@buildkitgg/shadcn/button"
import { NativeSelect, NativeSelectOption } from "@buildkitgg/shadcn/native-select"
import { CircleCheck, Images, TriangleAlert } from "lucide-react"
import { canPublishNow } from "../application/immediate"
import { useOrganization } from "../context"
import { reviewError } from "../domain/posts"
import { EmptyState } from "../ui/EmptyState"
import { ChannelMark } from "./ChannelMark"
import { InstagramCrop } from "./InstagramCrop"
import { Preview } from "./Preview"

type PreviewPanelProps = {
  active: string
  onPreview: (channel: string) => void
  onRemove?: () => void
  cropSlide?: number
  onSlide: (index: number) => void
}

export function PreviewPanel({ active, onPreview, onRemove, cropSlide, onSlide }: PreviewPanelProps) {
  const { data, draft: post, edit } = useOrganization()
  const error = reviewError(post)
  const carousel = !!post.video || !!post.asset || post.channels.some((c) => post.channelMedia?.[c]?.length)
  const channels = carousel ? post.channels.filter((c) => c === active) : post.channels
  const count = post.channels.length
  const all = count === 4 ? "All four channels" : "All " + count + " channels"
  const ready = count === 2 ? "Both channels" : all
  const action = import.meta.env.DEV && canPublishNow(data, post) ? "to publish." : "for review."
  const message = (count === 1 ? "This version is ready " : ready + " are ready ") + action
  const compare = () => edit(post, "03.12")

  return (
    <section
      data-motion="panel"
      className="min-w-0 border-l bg-muted px-[33px] py-6 min-[1281px]:pl-[50px] min-[1281px]:pr-[56px] min-[1281px]:py-8"
    >
      <div className="flex gap-2 items-center min-h-8 min-[1281px]:min-h-10">
        <h2 className="grow text-[17px] min-[1281px]:text-lg">{carousel ? "Preview" : "Channel previews"}</h2>
        {count > 0 && carousel && (
          <div className="relative">
            <NativeSelect
              aria-label="Preview channel"
              value={active}
              onChange={(e) => onPreview(e.target.value)}
              className="w-[184px] bg-background rounded-lg shadow-none [&_select]:h-10 [&_select]:shadow-none"
            >
              {post.channels.map((c) => (
                <NativeSelectOption key={c}>{c}</NativeSelectOption>
              ))}
            </NativeSelect>
            {active && (
              <span className="absolute pointer-events-none right-10 top-2.5">
                <ChannelMark decorative channel={active} />
              </span>
            )}
          </div>
        )}
        {count > 0 && !carousel && (
          <Button
            className="h-[26px] text-xs w-[102px] min-[1281px]:hidden"
            variant="secondary"
            onClick={compare}
            aria-label="Compare"
          >
            {!error && count === 2 ? "Both ready" : "Compare"}
          </Button>
        )}
      </div>
      {cropSlide !== undefined ? (
        <InstagramCrop slide={cropSlide} select={onSlide} />
      ) : (
        <>
          <div
            data-motion="reveal"
            key={channels.join(",")}
            className={
              carousel
                ? "max-w-[440px] mx-auto space-y-4 mt-[31px]"
                : "mx-auto max-w-[494px] max-[1281px]:max-w-none space-y-[22px] mt-5 min-[1281px]:space-y-[26px] min-[1281px]:mt-[43px]"
            }
          >
            {channels.map((c) => (
              <Preview key={c} post={post} channel={c} layout="composer" onRemove={onRemove} />
            ))}
          </div>
          {count > 0 && (
            <Button
              aria-label="Compare"
              title="Compare channel versions"
              onClick={compare}
              variant="secondary"
              className={
                "flex mx-auto mt-[27px] justify-start h-auto min-h-[46px] text-[13px] font-normal w-full whitespace-normal text-left " +
                (carousel ? "max-w-[465px]" : "max-w-[494px] max-[1281px]:hidden") +
                (error ? " bg-amber-100/80 text-amber-900 dark:bg-amber-950 dark:text-amber-100" : "")
              }
            >
              {error ? <TriangleAlert /> : <CircleCheck />}
              {error || message}
            </Button>
          )}
          {!count && (
            <EmptyState
              icon={Images}
              title="Choose where to post"
              description="Preview the caption and media for each channel."
              action="Choose channels"
              onClick={() => edit(post, "03.10")}
            />
          )}
        </>
      )}
    </section>
  )
}
