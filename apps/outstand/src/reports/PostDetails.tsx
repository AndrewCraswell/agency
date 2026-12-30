import { Button } from "@buildkitgg/shadcn/button"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { toast } from "@buildkitgg/shadcn/toast"
import { Copy, ChartNoAxesCombined, Clipboard, ChevronLeft, ChevronRight, ExternalLink, Link2 } from "lucide-react"
import { useState } from "react"
import { Preview } from "../compose/Preview"
import { useOrganization } from "../context"
import { https } from "../domain/connections"
import { channelPost, createPost } from "../domain/posts"
import { publishedOn } from "../domain/scheduling"

export function PostDetails() {
  const { data, draft, posts, edit } = useOrganization()

  const post = draft.channels.some((name) => publishedOn(draft, name))
    ? draft
    : posts.find((p) => p.status === "Published")

  const channels = post?.channels.filter((name) => publishedOn(post, name)) ?? []
  const [slide, setSlide] = useState(0)

  const [selected, pick] = useState(data.preferences.previewChannel)
  const channel = channels.find((name) => name === selected) ?? channels[0] ?? ""

  if (!post || !channel) {
    return <p>No published post selected.</p>
  }

  const version = channelPost(post, channel)
  const delivered = post.delivery?.[channel]
  const link = delivered?.status === "Published" ? https.safeParse(delivered.detail).data : undefined

  return (
    <>
      <div className="grid gap-6">
        <small>
          Published{" "}
          {new Date(post.date).toLocaleString("en-US", {
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
            timeZoneName: "short"
          })}
        </small>
        <div className="flex flex-wrap items-center justify-between gap-6">
          <Tabs
            className="grow"
            value={channel}
            onValueChange={(value) => {
              pick(value)
              setSlide(0)
            }}
          >
            <TabsList className="w-full" aria-label="Post destination">
              {channels.map((name) => (
                <TabsTrigger key={name} value={name}>
                  {name}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          {link ? (
            <Button
              className="min-w-44"
              variant="outline"
              render={<a aria-label="Open live post" href={link} target="_blank" rel="noopener noreferrer" />}
              nativeButton={false}
            >
              <ExternalLink />
              Open live post
            </Button>
          ) : (
            <Button className="min-w-44" variant="outline" onClick={() => edit(post, "09.04")}>
              <ChartNoAxesCombined />
              View results
            </Button>
          )}
        </div>
      </div>
      <section className="w-full max-w-[441px] mx-auto mt-1 [&_p]:leading-[19px] min-[1281px]:[&_[data-slot=card]]:min-h-[628px]">
        <Preview post={post} channel={channel} selectedSlide={slide} onSlideChange={setSlide} layout="review" />
      </section>
      {!!version.gallery?.length && (
        <div className="flex gap-2 items-center flex-wrap pl-11 -mt-2">
          {[version.asset, ...version.gallery].map((asset, i) => {
            const m = data.media.find((v) => v.id === asset)

            return (
              m && (
                <Button
                  className="size-16 p-0.5 overflow-hidden"
                  variant={i === slide ? "default" : "outline"}
                  aria-pressed={i === slide}
                  key={asset}
                  aria-label={"Slide " + (i + 1)}
                  onClick={() => setSlide(i)}
                >
                  <img className="object-cover size-full rounded-md" alt={m.alt} src={m.src} />
                </Button>
              )
            )
          })}
          <small className="grow text-center">
            Slide {slide + 1} of {version.gallery.length + 1}
          </small>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Previous slide"
            disabled={slide === 0}
            onClick={() => setSlide(slide - 1)}
          >
            <ChevronLeft />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Next slide"
            disabled={slide >= version.gallery.length}
            onClick={() => setSlide(slide + 1)}
          >
            <ChevronRight />
          </Button>
        </div>
      )}
      <div className="mt-auto pt-3 border-t flex gap-2 justify-between">
        <Button
          variant="outline"
          className="min-w-40"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(link ?? post.variants[channel] ?? post.body)
              toast.add({ title: link ? "Link copied" : "Caption copied" })
            } catch {
              toast.add({ title: link ? "Couldn’t copy the link." : "Couldn’t copy the caption." })
            }
          }}
        >
          {link ? (
            <>
              <Link2 />
              Copy link
            </>
          ) : (
            <>
              <Clipboard />
              Copy caption
            </>
          )}
        </Button>
        <Button
          className="min-w-48"
          onClick={() =>
            edit({
              ...createPost(post.format, post.workspaceId, post.title, post.body),
              channels: post.channels,
              asset: post.asset,
              alt: post.alt,
              gallery: post.gallery,
              channelMedia: post.channelMedia,
              variants: post.variants,
              instagramCrops: post.instagramCrops,
              video: post.video
            })
          }
        >
          <Copy />
          Reuse as draft
        </Button>
      </div>
    </>
  )
}
