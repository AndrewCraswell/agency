import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@buildkitgg/shadcn/accordion"
import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { toast } from "@buildkitgg/shadcn/toast"
import { ArrowLeft, ChevronDown, CircleAlert, ImagePlus, Info, Link2, MapPin } from "lucide-react"
import { useState, useRef } from "react"
import { independentDraft } from "../application/draftRecovery"
import { removePost } from "../application/postSelection"
import { useOrganization } from "../context"
import { type Post } from "../domain/model"
import {
  captionMeter,
  characterCount,
  channelPhotos,
  destinationError,
  hasVideo,
  reviewError,
  supportsComment
} from "../domain/posts"
import { Artwork } from "../ui/Artwork"
import { Disclosure } from "../ui/Disclosure"
import { Field } from "../ui/Field"
import { Status } from "../ui/Status"
import { ArticleBody, ArticleSection } from "./ArticleBody"
import { ArticleDetails } from "./ArticleDetails"
import { ArticleHeader } from "./ArticleHeader"
import { ArticleMetadata } from "./ArticleMetadata"
import { ArticleReview } from "./ArticleReview"
import { ChannelMedia } from "./ChannelMedia"
import { CompareVersions } from "./CompareVersions"
import { ComposerHeader } from "./ComposerHeader"
import { FirstCommentField } from "./FirstCommentField"
import { emphasize, linkedText, type Emphasis } from "./formatting"
import { MediaEditor } from "./MediaEditor"
import { MediaPicker } from "./MediaPicker"
import { PhotoStrip } from "./PhotoStrip"
import { PlaceField } from "./PlaceField"
import { PostToolbar } from "./PostToolbar"
import { Preview } from "./Preview"
import { PreviewPanel } from "./PreviewPanel"
import { PublishTabs } from "./PublishTabs"
import { usePostAccess } from "./usePostAccess"

const editorStyle = {
  Article: "min-h-[592px] leading-6 md:text-base border-0 shadow-none px-0",
  Text: "min-h-[166px] min-[1281px]:min-h-[196px] leading-[22px] min-[1281px]:leading-[23px]",
  Social: "min-h-[120px] leading-[23px]"
}

export function Compose() {
  const { id, draft: p, data, setDraft, back, change, modals, edit, discardDraft, flush } = useOrganization()
  const article = p.format === "Article"
  const [selectedTab, setTab] = useState(id === "03.02" ? "Instagram" : data.preferences["channel-" + p.id] || "Shared")
  const tab = p.channels.includes(selectedTab) ? selectedTab : "Shared"

  const editor = useRef<HTMLTextAreaElement>(null)
  const [linking, toggleLink] = useState(false)
  const linkInput = useRef<HTMLInputElement>(null)
  const linkTrigger = useRef<HTMLButtonElement | null>(null)

  function toggleLinkField(trigger: HTMLButtonElement) {
    linkTrigger.current = trigger
    toggleLink(!linking)

    if (!linking) {
      requestAnimationFrame(() => linkInput.current?.focus())
    }
  }

  const [link, setLink] = useState("")
  const [outline, showOutline] = useState(false)
  const [editing, toggleEditing] = useState(false)
  const [previous, remember] = useState<string>()
  const formatted = article && !editing && !!p.body.trim()

  function editBody(position: number, end = position) {
    toggleEditing(true)
    requestAnimationFrame(() => {
      editor.current?.focus()
      editor.current?.setSelectionRange(position, end)
    })
  }

  function showMedia() {
    setMedia(true)
    requestAnimationFrame(() =>
      document.getElementById("media-picker")?.scrollIntoView({
        block: "center",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"
      })
    )
  }

  const [media, setMedia] = useState(false)
  const [preview, setPreview] = useState(p.channels[0])

  const primary = p.channels.includes(preview) ? preview : p.channels[0]
  const shared = tab === "Shared" || article
  const instagramPhotos = channelPhotos(p, "Instagram")

  const cropping =
    tab === "Instagram" && !hasVideo(p, tab) && instagramPhotos.length > 0 && (p.variants.type ?? "Post") === "Post"

  const [slide, setSlide] = useState(id === "03.02" ? Math.max(0, instagramPhotos.length - 1) : 0)
  const cropSlide = cropping ? Math.min(slide, instagramPhotos.length - 1) : undefined
  const customer = data.workspaces.find((c) => c.id === p.workspaceId)
  const label = p.labels?.[0] ?? data.media.find((m) => m.id === p.asset)?.folder
  const location = p.variants.location ?? customer?.location
  const sharedCount = p.channels.filter((c) => p.variants[c] === undefined).length
  const active = tab === "Shared" ? primary : tab
  const xLength = characterCount(p.variants.X ?? p.body, "X")
  const tooLong = p.channels.includes("X") && xLength > 280
  const text = tab === "Shared" ? p.body : (p.variants[tab] ?? p.body)
  const { original: old, contributor, editable } = usePostAccess()
  const error = reviewError(p)
  const activeError = shared ? error : destinationError(p, tab)
  const issueChannel = !article && error && p.channels.find((c) => destinationError(p, c) === error)
  const meter = !article && captionMeter(p, tab)
  const words = article && editing ? (text.match(/\S+/gu)?.length ?? 0) : 0

  function selectChannel(value: string) {
    setTab(value)
    setSlide(0)

    if (value !== "Shared") {
      setPreview(value)
    }
  }

  const photoSpace =
    tab === "Instagram"
      ? "min-[1281px]:mt-5 min-[1281px]:min-h-[160px]"
      : "min-[1281px]:mt-[25px] min-[1281px]:min-h-[205px]"

  const mediaClass = "min-h-[108px] mt-[18px] space-y-5 " + (p.asset ? photoSpace : "min-[1281px]:min-h-[136px]")

  function patch(next: Partial<Post>) {
    setDraft({ ...p, ...next })
  }

  function variant(k: string, v: string) {
    patch({ variants: { ...p.variants, [k]: v } })
  }

  function write(value: string) {
    if (article) {
      remember(text)
    }

    if (tab === "Shared") {
      patch({ body: value })
    } else {
      variant(tab, value)
    }
  }

  function selection(): [number, number] {
    return [editor.current?.selectionStart ?? text.length, editor.current?.selectionEnd ?? text.length]
  }

  function resetChannel() {
    const variants = { ...p.variants }
    const channelMedia = { ...p.channelMedia }
    delete variants[tab]
    delete channelMedia[tab]
    patch({ variants, channelMedia: Object.keys(channelMedia).length ? channelMedia : undefined })
    setSlide(0)
  }

  function clearMedia() {
    const variants = { ...p.variants }
    delete variants.videoSrc
    patch({ asset: "", alt: "", gallery: undefined, video: undefined, variants })
  }

  function formatSelection(style: Emphasis) {
    const [start, end] = selection()
    const selected = text.slice(start, end)

    if (!selected) {
      toast.add({ title: "Select text to format it." })

      return
    }

    insert(emphasize(selected, style, article), true)
  }

  function insert(copy: string, preserve = false) {
    const field = editor.current

    if (!field) {
      if (formatted && text.length + copy.length <= 60000) {
        write(text + copy)
        editBody(text.length + copy.length)
      }

      return
    }

    const start = field.selectionStart
    const next = text.slice(0, start) + copy + text.slice(field.selectionEnd)

    if (next.length > 60000) {
      toast.add({ title: "Shorten the text before inserting more." })

      return
    }

    write(next)
    requestAnimationFrame(() => {
      field.focus()
      field.setSelectionRange(preserve ? start : start + copy.length, start + copy.length)
    })
  }

  function duplicate() {
    edit(independentDraft(p))
  }

  async function remove() {
    if (
      !(await modals.confirm({
        title: "Delete this post?",
        body: "“" + p.title + "” and its review notes will be removed from your workspace."
      }))
    ) {
      return
    }

    if (data.posts.some((item) => item.id === p.id)) {
      change((w) => removePost(w, p.id), "Removed " + p.title)

      if (!(await flush())) {
        return
      }
    }

    discardDraft(p.id)
    back()
  }

  if (!editable) {
    return (
      <main className="mx-auto max-w-lg py-16 space-y-5">
        <Button variant="outline" onClick={back}>
          <ArrowLeft />
          Planner
        </Button>
        <h1>{p.title}</h1>
        <Status post={p} />
        <p>You can start a new draft with this content. The original stays unchanged.</p>
        <Preview post={p} />
        <Button onClick={duplicate}>Start a new draft</Button>
      </main>
    )
  }

  if (id === "03.05" || id === "03.06") {
    return <MediaEditor video={id === "03.06"} />
  }

  if (id === "03.12") {
    return <CompareVersions />
  }

  if (id === "04.04") {
    return <ArticleReview />
  }

  return (
    <>
      {article ? <ArticleHeader outline={outline} toggleOutline={() => showOutline(!outline)} /> : <ComposerHeader />}
      <div
        className={
          "grid min-h-[calc(100vh-66px)] min-[1281px]:min-h-[calc(100vh-77px)] " +
          (article
            ? "min-[900px]:grid-cols-[minmax(0,1fr)_390px] min-[1150px]:grid-cols-[minmax(0,1fr)_420px] min-[1281px]:grid-cols-[minmax(0,1fr)_422px]"
            : "min-[768px]:grid-cols-[56%_44%] min-[1150px]:grid-cols-[55.3%_44.7%] min-[1281px]:grid-cols-[56.35%_43.65%]")
        }
      >
        <section
          className={
            article
              ? "min-w-0 px-7 pt-7 pb-6 space-y-6 w-full max-w-[762px] mx-auto min-[1281px]:translate-x-4"
              : "min-w-0 px-[27px] py-6 min-[1281px]:pl-[66px] min-[1281px]:pr-[69px] min-[1281px]:pt-[36px]"
          }
        >
          <Disclosure open={article && outline}>
            <ol aria-label="Article outline" className="grid gap-2">
              {text.split("\n\n").map((paragraph, index) => (
                <li key={index}>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      const start = text
                        .split("\n\n")
                        .slice(0, index)
                        .reduce((sum, p) => sum + p.length + 2, 0)

                      editBody(start, start + paragraph.length)
                    }}
                  >
                    {index + 1}. {paragraph.slice(0, 48)}
                  </Button>
                </li>
              ))}
            </ol>
          </Disclosure>
          {!article && <PublishTabs tab={tab} onChange={selectChannel} onReset={resetChannel} />}
          <div className={article ? "grid" : "rounded-[14px] border focus-within:border-ring"}>
            <PostToolbar
              article={
                article
                  ? {
                      cover: showMedia,
                      undo:
                        previous !== undefined
                          ? () => {
                              patch({ body: previous })
                              remember(undefined)
                            }
                          : undefined
                    }
                  : undefined
              }
              text={text}
              tab={tab}
              onWrite={write}
              onInsert={insert}
              onEmphasis={formatSelection}
              linking={linking}
              onLink={toggleLinkField}
              selection={selection}
            />
            <Disclosure open={linking}>
              <div className="flex items-center gap-2">
                <Input
                  ref={linkInput}
                  aria-label="Link URL"
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      event.stopPropagation()
                      toggleLink(false)
                      linkTrigger.current?.focus()
                    }
                  }}
                  type="url"
                  placeholder="https://"
                  value={link}
                  onChange={(e) => setLink(e.target.value)}
                />
                <Button
                  disabled={!URL.canParse(link) || !/^https?:\/\//i.test(link)}
                  onClick={() => {
                    const [from, to] = selection()
                    insert(linkedText(text.slice(from, to), link.trim(), article))
                    setLink("")
                    toggleLink(false)
                  }}
                >
                  Insert URL
                </Button>
              </div>
            </Disclosure>
            {article && (
              <div className="grid gap-6 pt-[36px] pb-4 pl-[7px] pr-4">
                <ArticleSection post={p} />
                <Input
                  aria-label="Title"
                  placeholder="Article title"
                  maxLength={150}
                  className="font-serif font-medium tracking-[-0.023em] md:text-[40px] h-[54px] px-0 shadow-none border-0"
                  value={p.title}
                  onChange={(e) => patch({ title: e.target.value })}
                />
              </div>
            )}
            {formatted ? (
              <div className="pl-[7px] pr-4 pb-10">
                <ArticleBody post={p} edit={editBody} />
              </div>
            ) : (
              <>
                <Textarea
                  ref={editor}
                  onFocus={() => article && toggleEditing(true)}
                  onKeyDown={(event) => {
                    if (
                      article &&
                      (event.ctrlKey || event.metaKey) &&
                      event.key === "Enter" &&
                      !event.nativeEvent.isComposing
                    ) {
                      event.preventDefault()
                      toggleEditing(false)

                      return
                    }

                    if (
                      (event.ctrlKey || event.metaKey) &&
                      !event.altKey &&
                      !event.shiftKey &&
                      ["b", "i"].includes(event.key)
                    ) {
                      event.preventDefault()
                      formatSelection(event.key === "b" ? "bold" : "italic")
                    }
                  }}
                  maxLength={60000}
                  aria-invalid={!!meter && meter.count > meter.limit}
                  aria-describedby={activeError && (p.body || p.title) ? "composer-error" : undefined}
                  aria-label={article ? "Article body" : tab + " caption"}
                  placeholder={article ? "Write your article…" : "Write your post…"}
                  className={
                    editorStyle[p.format] +
                    (article
                      ? ""
                      : " max-h-72 border-0 shadow-none resize-none rounded-none px-4 min-[1281px]:pl-[23px] min-[1281px]:pr-[42px] pt-[18px] pb-2 focus-visible:ring-0 md:text-base min-[1281px]:tracking-[0.01em]")
                  }
                  value={text}
                  onChange={(e) => write(e.target.value)}
                />
                {article && p.body.trim() && (
                  <div className="flex items-center justify-between mt-3">
                    <small>
                      {words} {words === 1 ? "word" : "words"} / {Math.ceil(words / 200)} min read
                    </small>
                    <Button
                      variant="outline"
                      aria-keyshortcuts="Control+Enter Meta+Enter"
                      onClick={() => toggleEditing(false)}
                    >
                      Done writing
                    </Button>
                  </div>
                )}
              </>
            )}
            {!article && (
              <div className="flex flex-wrap justify-between text-xs text-muted-foreground gap-2 px-4 min-[1281px]:px-[23px] pt-1 pb-4 min-h-[40px]">
                <span>
                  {tab !== "Shared" && p.variants[tab] !== undefined
                    ? tab + " only"
                    : "Shared with " + sharedCount + (sharedCount === 1 ? " channel" : " channels")}
                </span>
                {meter && (
                  <span className={meter.count > meter.limit ? "text-destructive" : ""}>
                    {meter.count} / {meter.limit.toLocaleString("en-US")} characters
                    {shared ? " on " + meter.channel : ""}
                  </span>
                )}
              </div>
            )}
          </div>

          {activeError && (p.body || p.title) && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <output id="composer-error" className="text-destructive">
                {activeError}
              </output>
              {shared && issueChannel && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    selectChannel(issueChannel)
                    requestAnimationFrame(() => editor.current?.focus())
                  }}
                >
                  Edit {issueChannel}
                </Button>
              )}
            </div>
          )}
          <div className={article ? "grid gap-4" : mediaClass}>
            {!shared && (
              <ChannelMedia
                key={p.id + tab}
                post={p}
                channel={tab}
                update={patch}
                slide={cropSlide}
                onSlide={setSlide}
              />
            )}
            {shared && p.video && (
              <div className="flex gap-3 flex-wrap items-center">
                <Button variant="outline" onClick={() => edit(p, "03.06")}>
                  Edit video
                </Button>
                <Button variant="ghost" onClick={clearMedia}>
                  Remove video
                </Button>
              </div>
            )}
            {shared && p.asset && !p.video && (
              <>
                {article ? (
                  <div className="overflow-hidden rounded-lg">
                    <Artwork post={p} large />
                  </div>
                ) : (
                  <PhotoStrip post={p} update={patch} onAdd={() => setMedia(!media)} />
                )}
                {!article && (
                  <div className="flex items-center gap-10 text-muted-foreground text-[13px] pt-1">
                    {label && (
                      <Badge className="h-[25px] rounded-md px-1.5" variant="secondary">
                        {label}
                      </Badge>
                    )}
                    {location && (
                      <span className="flex items-center gap-2">
                        <MapPin size={15} />
                        {location}
                      </span>
                    )}
                  </div>
                )}
              </>
            )}
            {cropSlide !== undefined && !p.instagramCrops?.[instagramPhotos[cropSlide].asset] && (
              <p className="flex gap-2.5 items-center text-amber-800 dark:text-amber-300">
                <CircleAlert size={16} />
                Check the crop on slide {cropSlide + 1} before sending.
              </p>
            )}
            {tooLong && (shared || tab === "X") && (
              <Button variant="outline" onClick={() => edit(p, "03.08")}>
                Shorten for X
              </Button>
            )}
            {shared && !p.asset && !article && !p.video && (
              <div className="flex gap-3 flex-wrap">
                <Button
                  variant="outline"
                  className="w-[146px] text-[13px]"
                  aria-expanded={media}
                  onClick={() => (media ? setMedia(false) : showMedia())}
                >
                  <ImagePlus />
                  <span className="grow">Add media</span>
                </Button>
                <Button
                  variant="outline"
                  className="w-[148px] text-[13px]"
                  aria-expanded={linking}
                  onClick={(event) => toggleLinkField(event.currentTarget)}
                >
                  <Link2 />
                  <span className="grow">Add link</span>
                </Button>
              </div>
            )}
            {article && p.asset && (
              <div className="flex gap-3 flex-wrap">
                <Button variant="outline" onClick={() => edit(p, "03.07")}>
                  Edit alt text
                </Button>
                <Button variant="ghost" onClick={clearMedia}>
                  Remove cover
                </Button>
              </div>
            )}
            {shared &&
              p.format === "Text" &&
              !p.asset &&
              !error &&
              !p.channels.some((c) => channelPhotos(p, c).length) && (
                <p className="text-muted-foreground min-[1281px]:pt-3.5">
                  You can publish this post as text{p.channels.length === 2 ? " on both channels" : ""}.
                </p>
              )}
            <Disclosure open={shared && media && !p.video}>
              <MediaPicker key={p.workspaceId + ":" + p.id} post={p} update={patch} close={() => setMedia(false)} />
            </Disclosure>
          </div>
          <Accordion
            multiple
            className={
              article
                ? ""
                : "border-y [&_[data-slot=accordion-trigger]]:min-h-[55px] min-[1281px]:[&_[data-slot=accordion-trigger]]:min-h-[63px] [&_[data-slot=accordion-trigger]]:items-center"
            }
          >
            {!contributor && (
              <AccordionItem value="post-details">
                <AccordionTrigger aria-label="Post details">
                  <span className="w-[138px] min-[1281px]:w-[178px]">Post details</span>
                  {!article && (
                    <span className="grow font-normal text-muted-foreground">
                      {p.asset ? "Labels, hashtags and location" : "Labels and links"}
                    </span>
                  )}
                </AccordionTrigger>
                <AccordionContent>
                  {!article && (
                    <div className="grid gap-3 mb-3">
                      <Field
                        label="Label"
                        value={label ?? ""}
                        onChange={(v) =>
                          patch({ labels: [v.slice(0, 150), ...(p.labels?.slice(1) ?? [])].filter(Boolean) })
                        }
                      />
                      <PlaceField variants={p.variants} channel={tab} onChange={(variants) => patch({ variants })} />
                      {p.asset && (
                        <Button variant="outline" onClick={() => edit(p, "03.07")}>
                          Edit alt text
                        </Button>
                      )}
                    </div>
                  )}
                  {article ? (
                    <ArticleMetadata change={variant} />
                  ) : (
                    <Field
                      label="Publish time in the workspace time zone"
                      type="datetime-local"
                      value={p.date}
                      onChange={(date) => patch({ date })}
                    />
                  )}
                </AccordionContent>
              </AccordionItem>
            )}
            {tab === "Instagram" ? (
              <Button
                className="w-full min-h-[62px] px-0 justify-start text-left gap-4"
                variant="ghost"
                onClick={() => edit(p, "03.11")}
              >
                <span className="w-[138px] min-[1281px]:w-[176px]">Instagram options</span>
                <span className="grow text-muted-foreground font-normal">First comment, location and link preview</span>
                <ChevronDown />
              </Button>
            ) : (
              <AccordionItem value="details">
                <AccordionTrigger aria-label="More options">
                  <span className="w-[138px] min-[1281px]:w-[176px]">More options</span>
                  {!article && (
                    <span className="grow font-normal text-muted-foreground">
                      {p.asset ? "First comment, auto-replies and boost" : "First comment and tracking links"}
                    </span>
                  )}
                </AccordionTrigger>
                <AccordionContent>
                  <div className="grid gap-4">
                    {tab === "Shared" && p.channels.includes("Instagram") && (
                      <Button variant="outline" onClick={() => edit(p, "03.09")}>
                        First comment and auto-replies
                      </Button>
                    )}
                    {import.meta.env.DEV && !article && !contributor && p.channels.length > 0 && (
                      <Button variant="outline" onClick={() => edit(p, "06.08")}>
                        Boost and budget
                      </Button>
                    )}
                    {tab === "Shared" &&
                      !article &&
                      p.channels.map((channel) =>
                        channel !== "Instagram" && supportsComment(channel) ? (
                          <FirstCommentField key={channel} channel={channel} post={p} update={patch} />
                        ) : null
                      )}
                    {!article && (
                      <Field label="Link" value={p.variants.link || ""} onChange={(v) => variant("link", v)} />
                    )}
                    <Button variant="outline" onClick={duplicate}>
                      Duplicate
                    </Button>
                    {old && !contributor && (
                      <Button variant="destructive" onClick={remove}>
                        Delete post
                      </Button>
                    )}
                  </div>
                </AccordionContent>
              </AccordionItem>
            )}
          </Accordion>
          {tab === "Instagram" && (
            <p className="mt-6 text-[13px] text-muted-foreground flex items-center gap-2">
              <Info size={15} />
              Instagram doesn’t support link previews on this post.
            </p>
          )}
        </section>
        {article ? (
          <ArticleDetails onCover={showMedia} />
        ) : (
          <PreviewPanel
            active={active}
            onSlide={setSlide}
            cropSlide={cropSlide}
            onPreview={(c) => {
              if (shared) {
                setPreview(c)
              } else {
                selectChannel(c)
              }
            }}
            onRemove={shared ? clearMedia : undefined}
          />
        )}
      </div>
    </>
  )
}
