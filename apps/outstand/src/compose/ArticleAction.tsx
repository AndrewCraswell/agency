import { Button } from "@buildkitgg/shadcn/button"
import { Card, CardContent } from "@buildkitgg/shadcn/card"
import { DialogClose } from "@buildkitgg/shadcn/dialog"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { RadioGroup, RadioGroupItem } from "@buildkitgg/shadcn/radio-group"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { Sparkles } from "lucide-react"
import { useState } from "react"
import { canPublishNow } from "../application/immediate"
import { ProviderIcon } from "../connections/BlogSites"
import { useOrganization } from "../context"
import { articleExcerpt } from "../domain/article"
import { workspaceZone } from "../domain/clock.ts"
import { zoneName } from "../domain/dates"
import { createPost, reviewError, validSchedule } from "../domain/posts"
import { Artwork } from "../ui/Artwork"
import { Choice } from "../ui/Choice"
import { Face } from "../ui/Face"
import { Status } from "../ui/Status"
import { ChannelMark } from "./ChannelMark"
import { usePostAccess } from "./usePostAccess"

const footer = "flex gap-3 mt-auto justify-end -mb-1 pt-[22px] border-t [&>button]:text-[13px]"

function ArticleShare() {
  const { draft, edit, nameOf } = useOrganization()

  const excerpts = [
    articleExcerpt(draft),
    draft.title,
    ...draft.body
      .split("\n\n")
      .slice(1)
      .filter((t) => !t.startsWith("## "))
  ]

  const copy = (index: number) => [excerpts[index], draft.variants.link].filter(Boolean).join("\n\n")
  const [index, choose] = useState(0)
  const [text, setText] = useState(() => copy(0))
  const [cover, chooseCover] = useState("Text only")
  const media = cover === "Include cover" && !!draft.asset

  function create() {
    const version = createPost(media ? "Social" : "Text", draft.workspaceId, draft.title, text)
    edit({ ...version, channels: ["LinkedIn"], asset: media ? draft.asset : "", alt: media ? draft.alt : "" })
  }

  return (
    <>
      <small className="-mt-2">The original article stays in your planner.</small>
      <Card className="mt-3 min-h-[305px] py-[17px] mx-0.5">
        <CardContent className="px-[17px] grid content-start gap-4 grow">
          <div className="flex gap-3 items-center [&>span]:size-[42px] [&_svg]:size-6">
            <Face name={nameOf(draft.workspaceId)} large />
            <div className="grid grow gap-1">
              <h3 className="text-[15px]">{nameOf(draft.workspaceId)}</h3>
              <small>LinkedIn</small>
            </div>
            <ChannelMark channel="LinkedIn" />
          </div>
          <Textarea
            aria-label="LinkedIn post"
            maxLength={60000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="min-h-[113px] max-h-56 border-0 px-0 py-1 resize-none shadow-none md:text-[16px] leading-[22px]"
          />
          {media && <Artwork post={draft} large />}
          <div className="flex justify-around border-t text-[13px] text-muted-foreground pt-5">
            {["Like", "Comment", "Repost", "Send"].map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
        </CardContent>
      </Card>
      <div className="flex gap-4 mt-4">
        <Button
          variant="secondary"
          className="w-[180px] text-[13px]"
          onClick={() => {
            const next = (index + 1) % excerpts.length
            setText(copy(next))
            choose(next)
          }}
        >
          <Sparkles />
          <span className="grow">Try another draft</span>
        </Button>
        {draft.asset && (
          <Choice label="Media" value={cover} options={["Text only", "Include cover"]} onChange={chooseCover} />
        )}
      </div>
      <small className="mt-1.5">This creates a separate social post for review.</small>
      <footer className={footer}>
        <DialogClose render={<Button variant="outline" className="w-[86px]" />}>Cancel</DialogClose>
        <Button disabled={!text.trim()} className="w-40" onClick={create}>
          Create draft
        </Button>
      </footer>
    </>
  )
}

export function ArticleAction() {
  const { draft, id, save, edit, data, nameOf, now } = useOrganization()
  const { contributor, editable, original } = usePostAccess()

  const [mode, choose] = useState(
    import.meta.env.DEV && draft.status === "Draft" && canPublishNow(data, draft) ? "Now" : "Schedule"
  )

  const [day, setDay] = useState(draft.date.slice(0, 10))
  const [time, setTime] = useState(draft.date.slice(11, 16))
  const date = day && time ? day + "T" + time : ""

  if (id === "04.08") {
    return <ArticleShare />
  }

  if (contributor || !editable) {
    return <p>Ask an editor to schedule this article.</p>
  }

  const paused = data.preferences["paused-" + draft.workspaceId] === "yes"
  const site = draft.channels[0] || "Blog"
  const workspace = data.workspaces.find((c) => c.id === draft.workspaceId)
  const address = data.preferences[site + "-site-" + draft.workspaceId] || workspace?.site

  const approved =
    original &&
    ["Approved", "Scheduled"].includes(original.status) &&
    JSON.stringify({ ...draft, date: original.date }) === JSON.stringify(original)

  const privateDraft = mode === "Draft"
  const ready = approved && !draft.clientReview?.length
  const issue = reviewError(ready ? { ...draft, status: "Scheduled" } : draft)
  const zone = workspaceZone(data.preferences, draft.workspaceId)

  const immediate = mode === "Now"
  const allowed = import.meta.env.DEV && canPublishNow(data, draft)
  const invalidTime = ready && mode === "Schedule" && !validSchedule(date, now.getTime(), zone)

  const disabled =
    !privateDraft && (!!issue || (immediate && !allowed) || !!((immediate || ready) && paused) || !!invalidTime)

  const scheduleLabel = ready ? "Schedule article" : "Send for review"
  const next = immediate ? "Confirm publishing" : scheduleLabel
  const reviewStatus = ready ? " approved" : " needs review before scheduling"

  function submit() {
    if (immediate && allowed) {
      edit(draft, "06.02")
    } else if (privateDraft) {
      void save({ ...draft, status: "Draft", date })
    } else if (ready && !disabled) {
      void save({ ...draft, status: "Scheduled", date }, "04.06")
    } else if (!ready) {
      edit({ ...draft, date }, "06.03")
    }
  }

  return (
    <>
      <div className="flex gap-4 items-start border-b pb-[34px] [&>span:first-child]:size-[46px]">
        <ProviderIcon platform={site} />
        <div className="grid gap-1 grow">
          <h3 className="text-base">{draft.variants.blog || draft.variants.collection || nameOf(draft.workspaceId)}</h3>
          <small>{address}</small>
        </div>
        <div className="mr-10">
          <Status post={draft} />
        </div>
      </div>
      <div className="grid gap-2 pt-1">
        <h2 className="text-[19px]">{draft.title}</h2>
        <small>
          Version {draft.revision}
          {allowed && !ready ? " ready to publish" : reviewStatus}
        </small>
      </div>
      <RadioGroup aria-label="Publishing options" value={mode} onValueChange={choose} className="mt-6 gap-10">
        <Label className="flex gap-3 items-start">
          <RadioGroupItem value="Now" disabled={!allowed} />
          <span className="grid gap-2">
            Publish now
            <small className="font-normal text-[13px]">
              {allowed
                ? "Simulate delivery now. Nothing goes live."
                : "Available after approval in the local simulator."}
            </small>
          </span>
        </Label>
        <div className="grid gap-5">
          <Label className="flex gap-3 items-start">
            <RadioGroupItem value="Schedule" />
            <span className="grid gap-2">
              Schedule
              <small className="font-normal text-[13px]">
                {paused
                  ? "Resume publishing before scheduling."
                  : "Times use " + zoneName(now, zone) + ". Delivery is simulated."}
              </small>
            </span>
          </Label>
          <div className="ml-8 grid grid-cols-[1.32fr_1fr] gap-4 mb-2.5">
            <Input
              type="date"
              aria-label="Publish date"
              aria-invalid={!!invalidTime}
              className="h-10"
              disabled={mode !== "Schedule"}
              value={day}
              onChange={(e) => setDay(e.target.value)}
            />
            <Input
              type="time"
              aria-label={"Publish time in " + zone}
              aria-invalid={!!invalidTime}
              className="h-10"
              disabled={mode !== "Schedule"}
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
          </div>
        </div>
        <Label className="flex gap-3 items-start">
          <RadioGroupItem value="Draft" />
          <span className="grid gap-2">
            Save as a private draft<small className="font-normal text-[13px]">Keep the article in Outstand.</small>
          </span>
        </Label>
      </RadioGroup>
      {invalidTime && !issue && !paused && (
        <p role="alert" className="text-destructive">
          Choose a future date and time in {zoneName(now, zone)}.
        </p>
      )}
      {!privateDraft && issue && (
        <p role="alert" className="text-destructive">
          {issue}
        </p>
      )}
      <footer className={footer}>
        <DialogClose render={<Button variant="outline" className="w-[86px]" />}>Cancel</DialogClose>
        <Button className="w-40" disabled={disabled} onClick={submit}>
          {privateDraft ? "Save draft" : next}
        </Button>
      </footer>
    </>
  )
}
