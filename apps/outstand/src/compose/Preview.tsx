import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Card, CardContent, CardHeader, CardFooter } from "@buildkitgg/shadcn/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@buildkitgg/shadcn/dropdown-menu"
import { Separator } from "@buildkitgg/shadcn/separator"
import { ChevronLeft, ChevronRight, Ellipsis, Pencil, ShieldCheck, Globe, ThumbsUp, Share2 } from "lucide-react"
import { MessageSquare, MessageCircle, Share, Send, Heart, Repeat2, Bookmark } from "lucide-react"
import { useState } from "react"
import { useOrganization } from "../context"
import { type Post } from "../domain/model"
import { channelPost, destinationError, destinationContent } from "../domain/posts"
import { totals } from "../domain/reports"
import { matchesAccount } from "../domain/scheduling"
import { Artwork } from "../ui/Artwork"
import { Face } from "../ui/Face"
import { ChannelMark } from "./ChannelMark"
import { InstagramPhoto } from "./InstagramCrop"

const photoSize = {
  post: "",
  composer: "aspect-square",
  feed: "aspect-[368/380]",
  review: "aspect-[424/390] max-[1281px]:aspect-[386/271] max-[1149px]:aspect-[342/228]",
  changes: "aspect-[424/390]",
  client: "aspect-[422/381]",
  confirmation: "aspect-[422/381]",
  inspection: "aspect-[441/416]",
  compare: "h-[187px]"
}

export function Preview({
  post: source,
  channel,
  layout = "post",
  selectedSlide,
  onSlideChange,
  onEdit,
  onRemove,
  approval,
  initialSlide = 0
}: {
  onEdit?: () => void
  onRemove?: () => void
  selectedSlide?: number
  onSlideChange?: (index: number) => void
  approval?: string
  initialSlide?: number
  layout?: keyof typeof photoSize
  post: Post
  channel?: string
}) {
  const [localSlide, setLocalSlide] = useState(initialSlide)
  const slide = selectedSlide ?? localSlide
  const setSlide = onSlideChange ?? setLocalSlide
  const platform = channel || source.channels[0]
  const post = channelPost(source, platform)
  const content = destinationContent(source, platform)
  const comment = content.firstComment
  const assets = [post.asset, ...(post.gallery ?? [])]
  const index = Math.min(slide, assets.length - 1)
  const { nameOf, data, edit, queries } = useOrganization()
  const brand = nameOf(post.workspaceId)
  const account = data.accounts.find((a) => a.platform === platform && matchesAccount(source, a, data.accounts))

  const location = content.location
  const clip = content.video ?? ""
  const poster = data.media.find((m) => m.id === post.asset && m.src !== clip)?.src
  const issue = layout === "compare" ? destinationError(source, platform) : ""
  const displayName = account?.name || brand
  const handle = platform === "Instagram" ? displayName.replace(/^@/, "") : displayName

  const crop =
    platform === "Instagram" && (post.variants.type ?? "Post") === "Post"
      ? post.instagramCrops?.[assets[index]]
      : undefined

  const confirmation = layout === "confirmation"
  const textReview = (confirmation || layout === "client" || layout === "review") && !post.asset && !clip
  const reviewing = confirmation || layout === "client" || layout === "review" || layout === "changes"
  const reviewingPhoto = reviewing && !!post.asset && post.format !== "Article"
  const facebook = platform === "Facebook" && (reviewing || layout === "composer")
  const publicPost = facebook || (reviewingPhoto && platform === "LinkedIn")
  const feed = layout === "feed"
  const instagram = (reviewingPhoto || feed) && platform === "Instagram"
  const compare = layout === "compare"
  const compareInstagram = compare && platform === "Instagram"
  const slideCount = compareInstagram ? " right-[calc(50%-68px)] top-2.5 min-w-14" : " right-4 top-[15px] min-w-[88px]"

  const reviewBadge =
    approval && !issue ? (
      <small className="flex text-primary font-medium gap-2 items-center">
        <ShieldCheck size={16} />
        {approval}
      </small>
    ) : null

  const composer = layout === "composer"
  const written = composer && !post.asset
  const photo = composer && !!post.asset

  const arrows =
    photo || reviewing || feed || (compare && !compareInstagram)
      ? "-translate-y-1/2 opacity-0 group-hover/photos:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"
      : "-translate-y-1/2"

  const inspection = layout === "inspection"
  const framed = layout !== "post"
  const cardClass = post.asset ? "pt-2 gap-2" : "max-[1281px]:gap-3 max-[1281px]:py-3"
  const headerClass = layout === "review" ? "px-4 max-[1281px]:pt-1" : undefined
  const reviewContent = layout === "review" ? "px-4 max-[1149px]:text-[13px] max-[1149px]:space-y-2" : ""
  const textContent = confirmation ? "px-[18px] grow flex flex-col" : "px-[18px] [&_[data-slot=separator]]:mt-[18px]"
  const contentClass = textReview ? textContent : reviewContent
  const article = post.format === "Article"

  const results = (written || textReview) && platform === "LinkedIn" ? queries.results(post.workspaceId, platform) : []
  const followers = results.length ? totals(results).followers : undefined
  const identity = written && handle !== brand ? handle : platform

  const nameLine =
    followers === undefined ? identity : followers.toLocaleString() + (followers === 1 ? " follower" : " followers")

  const info = (photo || instagram || (composer && platform !== "Instagram")) && location ? location : nameLine
  const caption = content.text
  const custom = post.variants[platform] !== undefined

  const customCaption =
    platform === "X" && caption.length < post.body.length ? "Shorter caption for X" : "Custom caption for " + platform

  const socialHeader = written ? "px-0 min-[1281px]:[&_img]:size-5" : "px-4"
  const largeAvatar = (written || textReview) && platform === "LinkedIn"
  const reviewHeader = reviewingPhoto ? "px-4" : headerClass
  const standardHeader = textReview ? "px-[18px]" : reviewHeader

  const standardContent =
    reviewingPhoto || photo || feed
      ? "px-4 pt-1 max-[1281px]:text-[13px] max-[1281px]:leading-[18px]" + (feed ? " space-y-3" : "")
      : "space-y-3 pt-2 " + contentClass

  const captionLeading = photo || reviewingPhoto || feed ? "leading-[19px]" : "leading-relaxed"

  function captionStyle() {
    if (written) {
      return "whitespace-pre-line wrap-anywhere text-[15px] leading-5 min-[1281px]:text-base min-[1281px]:leading-[22px] grow"
    }

    if (compare) {
      return (
        "whitespace-pre-line wrap-anywhere grow pt-2.5 " +
        (comment ? "text-[13px] leading-[18px]" : "text-[15px] leading-5")
      )
    }

    if (inspection) {
      return "whitespace-pre-line line-clamp-5 text-xs leading-relaxed"
    }

    return "whitespace-pre-line break-words " + (textReview ? "text-[16px] leading-[22px]" : captionLeading)
  }

  function style() {
    if (feed) {
      return "min-h-[592px] pt-3 pb-3 gap-3"
    }

    if (compare) {
      return "min-h-[550px] p-4 gap-3.5 min-w-0 rounded-xl shadow-none"
    }

    if (reviewingPhoto) {
      const minimum = layout === "changes" ? "min-h-[574px]" : "min-h-[634px]"

      const height =
        layout === "review"
          ? "min-[1281px]:min-h-[642px] min-[1150px]:max-[1281px]:min-h-[515px] max-[1149px]:min-h-[472px] max-[1281px]:pt-[13px]"
          : minimum

      return "pt-3 pb-4 gap-3 max-[1149px]:pb-3 max-[1149px]:[&_[data-slot=card-content]]:pt-0 " + height
    }

    if (photo) {
      return "pt-3 pb-3.5 gap-3"
    }

    if (written) {
      return "p-4 gap-5 max-[1281px]:pt-3 min-h-[269px] min-[1281px]:first:min-h-[290px]"
    }

    if (confirmation) {
      return "pt-[17px] pb-[25px] gap-4 min-h-[305px]"
    }

    return textReview ? "pt-[17px] pb-[14px] gap-[16px] min-h-[289px]" : cardClass
  }

  return (
    <Card className={style()}>
      {compare ? (
        <CardHeader className="px-0 gap-4 mb-2.5 [&_img]:size-5 [&_h3]:text-[15px]">
          <div className="flex items-center gap-3.5 pl-0.5">
            <ChannelMark channel={platform} decorative />
            <h3 className="grow">{platform}</h3>
            <Badge variant="secondary" className="w-[38px] h-6 rounded-md">
              v{post.revision}
            </Badge>
          </div>
          <small className="font-medium truncate" title={displayName}>
            {compareInstagram && account ? "@" + handle : handle}
          </small>
        </CardHeader>
      ) : (
        <CardHeader className={composer ? socialHeader : standardHeader}>
          <div className="flex items-center gap-3">
            {largeAvatar ? (
              <div className="min-[1281px]:size-[42px] min-[1281px]:[&>span]:size-full min-[1281px]:[&_svg]:size-6">
                <Face name={brand} large />
              </div>
            ) : (
              <Face name={brand} large={textReview || composer || reviewingPhoto || feed} />
            )}
            <div
              className={"grow min-w-0 " + (written && platform === "X" ? "min-[1281px]:flex items-center gap-4" : "")}
            >
              <h3 className={written ? "truncate min-[1281px]:text-[15px]" : "truncate"}>
                {photo || reviewingPhoto || feed ? handle : brand}
              </h3>
              <small className={composer || reviewingPhoto || feed ? "block truncate" : undefined}>
                {info}
                {publicPost && "   /   Public"}
              </small>
            </div>
            {publicPost && <Globe className="size-4 text-primary mr-2" />}
            {!publicPost && platform && <ChannelMark channel={platform} />}
            {!platform && <Badge variant="outline">{post.format}</Badge>}
            {instagram && <Ellipsis size={16} className="text-muted-foreground mr-1" />}
            {photo && (
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="ghost" size="icon-xs" aria-label="Media actions" />}>
                  <Ellipsis />
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuItem onClick={() => edit(source, "03.12")}>Compare channels</DropdownMenuItem>
                  {onRemove && (
                    <>
                      <DropdownMenuItem onClick={() => edit(source, "03.07")}>Edit alt text</DropdownMenuItem>
                      <DropdownMenuItem onClick={onRemove}>Remove media</DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </CardHeader>
      )}
      {clip ? (
        <video
          controls
          preload="metadata"
          className="max-h-[52svh] w-full bg-black rounded-md"
          aria-label={"Preview " + post.title}
          src={clip}
          poster={poster}
        >
          <track
            kind="captions"
            label="English"
            srcLang="en"
            src={clip.startsWith("/art/") ? clip.slice(0, -5) + ".vtt" : undefined}
          />
        </video>
      ) : (
        post.asset && (
          <div
            className={
              "relative overflow-hidden group/photos " +
              (photo || reviewingPhoto ? "[&_img]:rounded-none " : "") +
              (compare ? "bg-muted rounded-lg " : "") +
              (crop && !compare ? "aspect-[4/5] max-h-[52svh] bg-muted" : photoSize[layout])
            }
          >
            {crop || (compare && platform === "Instagram" && (post.variants.type ?? "Post") === "Post") ? (
              <InstagramPhoto post={post} asset={assets[index]} frame={crop ?? { x: 50, y: 50, zoom: 100 }} />
            ) : (
              <Artwork
                post={
                  index ? { ...post, asset: assets[index], alt: post.variants["alt-" + assets[index]] ?? "" } : post
                }
                large={!framed}
                cover={framed}
              />
            )}
            {assets.length > 1 && (
              <>
                <Badge
                  className={
                    "absolute right-3 top-3 " +
                    (compare || photo || reviewingPhoto || feed ? "bg-black/60 text-white h-6 px-3 rounded-md" : "") +
                    (compare ? slideCount : "")
                  }
                >
                  {compare && platform !== "Instagram" ? assets.length + " photos" : index + 1 + " / " + assets.length}
                </Badge>
                {(index > 0 || compareInstagram) && (
                  <Button
                    className={
                      "absolute top-1/2 " + (compareInstagram ? "left-3 size-[34px] shadow-none " : "left-2 ") + arrows
                    }
                    aria-label="Previous photo"
                    variant="outline"
                    size="icon-sm"
                    onClick={() => setSlide((index + assets.length - 1) % assets.length)}
                  >
                    <ChevronLeft />
                  </Button>
                )}
                {(index < assets.length - 1 || compareInstagram) && (
                  <Button
                    className={
                      "absolute top-1/2 " +
                      (compareInstagram ? "right-3 size-[34px] shadow-none " : "right-2 ") +
                      arrows
                    }
                    aria-label="Next photo"
                    variant="outline"
                    size="icon-sm"
                    onClick={() => setSlide((index + 1) % assets.length)}
                  >
                    <ChevronRight />
                  </Button>
                )}
              </>
            )}
          </div>
        )
      )}
      <CardContent
        className={compare || written ? "px-0 grow min-w-0" : standardContent + (reviewingPhoto ? " grow" : "")}
      >
        {!compare &&
          !inspection &&
          layout !== "changes" &&
          !article &&
          !facebook &&
          platform !== "LinkedIn" &&
          platform !== "X" && (
            <div className={photo || reviewingPhoto || feed ? "flex gap-[14px]" : "flex gap-5 text-muted-foreground"}>
              <Heart size={18} />
              {photo || reviewingPhoto || feed ? <MessageCircle size={18} /> : <MessageSquare size={18} />}
              <Send size={18} />
              <Bookmark className="ml-auto" size={18} />
            </div>
          )}
        {!article && ["YouTube", "Pinterest", "Reddit"].includes(platform) && <h3>{post.title}</h3>}
        {article && <h1 className="font-serif text-4xl">{post.title}</h1>}
        <p className={captionStyle()}>{compare || reviewingPhoto ? caption.replace(/\n{2,}/g, "\n") : caption}</p>
        {!article &&
          platform !== "Instagram" &&
          post.variants.link &&
          /^https?:\/\//i.test(post.variants.link) &&
          URL.canParse(post.variants.link) && (
            <p className="border rounded-md p-3 text-primary text-[13px] wrap-anywhere">{post.variants.link}</p>
          )}
        {layout !== "feed" && !inspection && comment && (
          <p
            className={
              "whitespace-pre-wrap wrap-anywhere " +
              (reviewingPhoto ? "pt-2 border-t text-[13px] leading-[18px] mt-auto" : "") +
              (compare ? "text-[13px] leading-[18px]" : "")
            }
          >
            <b className={compare ? "text-primary text-xs leading-6" : "text-primary"}>First comment</b>
            <br />
            {comment}
          </p>
        )}
        {!compare && !inspection && layout !== "changes" && (
          <>
            {(platform === "LinkedIn" || platform === "X" || facebook) && (
              <Separator className={confirmation ? "mt-auto" : undefined} />
            )}
            {facebook && (
              <div className="flex justify-between items-center px-2 pr-12 text-muted-foreground text-[13px]">
                <span className="inline-flex items-center gap-2">
                  <ThumbsUp size={15} />
                  Like
                </span>
                <span className="inline-flex items-center gap-2">
                  <MessageCircle size={15} />
                  Comment
                </span>
                <span className="inline-flex items-center gap-2">
                  <Share2 size={15} />
                  Share
                </span>
              </div>
            )}
            {platform === "LinkedIn" && (
              <div className="grid grid-cols-4 text-center text-muted-foreground text-xs font-medium -mx-4">
                {["Like", "Comment", "Repost", "Send"].map((label) => (
                  <span key={label}>{label}</span>
                ))}
              </div>
            )}
            {platform === "X" && (
              <div className="grid grid-cols-4 justify-items-center text-muted-foreground -mx-4">
                <MessageCircle size={18} />
                <Repeat2 size={18} />
                <Heart size={18} />
                <Share size={18} />
              </div>
            )}
          </>
        )}
        {issue && <p className="text-destructive text-[13px]">{issue}</p>}
        {!comment && reviewBadge}
      </CardContent>
      {compare && (
        <CardFooter className="grid gap-3 px-0 pt-4 border-t [&_small]:font-semibold [&_button]:font-semibold [&_small]:leading-4">
          {comment && reviewBadge ? (
            reviewBadge
          ) : (
            <small className={custom ? "text-primary" : ""}>{custom ? customCaption : "Shared caption"}</small>
          )}
          <Button variant="outline" onClick={onEdit} className="h-[33px] text-[13px] shadow-none">
            <Pencil />
            <span className="grow">Edit {platform}</span>
          </Button>
        </CardFooter>
      )}
    </Card>
  )
}
