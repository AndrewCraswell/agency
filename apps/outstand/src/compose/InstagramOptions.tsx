import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { Popover, PopoverContent, PopoverTrigger } from "@buildkitgg/shadcn/popover"
import { Switch } from "@buildkitgg/shadcn/switch"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { Check, RotateCcw } from "lucide-react"
import { useState } from "react"
import { useOrganization } from "../context"
import { channelPhotos } from "../domain/posts"
import { replyRuleError } from "../domain/replyRules"
import { ReplyRuleFields } from "../inbox/ReplyRuleFields"
import { Field } from "../ui/Field"
import { PlaceField } from "./PlaceField"
import { usePostAccess } from "./usePostAccess"

export function InstagramOptions({ parent }: { parent: string }) {
  const { id, nameOf, setDraft, go, draft: p, data } = useOrganization()
  const [options, setOptions] = useState(p.variants)
  const { editable } = usePostAccess()
  const instagram = id === "03.11"
  const count = channelPhotos(p, "Instagram").length
  const photos = count === 1 ? "1 photo" : count + " photos in this carousel"
  const account = data.accounts.find((a) => a.workspaceId === p.workspaceId && a.platform === "Instagram")

  function update(key: string, value: string) {
    setOptions({ ...options, [key]: value })
  }

  if (!editable) {
    return <p>This post is read-only. Start a new draft to make changes.</p>
  }

  return (
    <>
      {instagram && (
        <>
          <p className="text-muted-foreground border-b pb-7">
            Changes here apply to {account?.name || nameOf(p.workspaceId)} only.
          </p>
          <div className="mt-4 mb-5 space-y-4">
            <h3>Post type</h3>
            <Tabs value={options.type || "Post"} onValueChange={(v) => update("type", v)}>
              <TabsList aria-label="Post type" className="w-full">
                {["Post", "Reel", "Story"].map((type) => (
                  <TabsTrigger key={type} value={type}>
                    {type}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <small className="block">{p.video ? "Video" : photos}</small>
          </div>
        </>
      )}
      <div className={instagram ? "space-y-5 mb-7" : "space-y-5 mt-7 mb-4"}>
        <Label className="flex items-start justify-between">
          <span className={"grid gap-2 " + (instagram ? "font-semibold text-base" : "")}>
            First comment{!instagram && <small className="font-normal text-[13px]">Instagram</small>}
          </span>
          <Switch
            aria-label="First comment"
            disabled={options.type === "Story"}
            checked={options.type !== "Story" && options.firstEnabled !== "off"}
            onCheckedChange={(v) => update("firstEnabled", v ? "on" : "off")}
          />
        </Label>
        {options.type === "Story" && <small>Stories don’t include a first comment.</small>}
        {options.type !== "Story" &&
          options.firstEnabled !== "off" &&
          (instagram ? (
            <div className="border p-3.5 rounded-xl focus-within:border-ring">
              <Textarea
                value={options.firstComment ?? ""}
                aria-label="First comment text"
                className="p-0 min-h-[58px] shadow-none border-0 resize-none focus-visible:ring-0"
                onChange={(e) => update("firstComment", e.target.value)}
              />
              <small>Saved with the Instagram version</small>
            </div>
          ) : (
            <Input
              aria-label="First comment text"
              className="h-10"
              value={options.firstComment ?? ""}
              onChange={(e) => update("firstComment", e.target.value)}
            />
          ))}
      </div>
      {instagram ? (
        <>
          <div className="space-y-4">
            <PlaceField label="Location" channel="Instagram" variants={options} onChange={setOptions} />
            <div className="flex items-center justify-between">
              <small>
                {options.instagramLocation === undefined
                  ? "Using the location from the shared post"
                  : "Instagram location"}
              </small>
              <Popover>
                <PopoverTrigger render={<Button variant="link" size="sm" />}>Tagged accounts</PopoverTrigger>
                <PopoverContent align="end">
                  <Field label="Tagged accounts" value={options.tags ?? ""} onChange={(v) => update("tags", v)} />
                </PopoverContent>
              </Popover>
            </div>
          </div>
          <div className="mt-5 space-y-5">
            <div className="flex items-center justify-between">
              <h3>Link preview</h3>
              <Badge variant="outline" className="bg-muted w-32 text-muted-foreground">
                Unavailable
              </Badge>
            </div>
            <p className="text-muted-foreground">Instagram won’t show a link card. The caption is unchanged.</p>
          </div>
          <Button
            variant="ghost"
            className="mt-auto text-primary self-start gap-9"
            onClick={() => {
              const next = { ...options }
              delete next.instagramLocation
              delete next.instagramPageId
              delete next.tags
              delete next.type
              next.firstComment = p.variants.firstComment || ""
              next.firstEnabled = p.variants.firstEnabled || "on"
              setOptions(next)
            }}
          >
            <RotateCcw />
            Reset to shared
          </Button>
        </>
      ) : (
        <ReplyRuleFields options={options} onChange={setOptions} />
      )}
      <div className={"flex gap-3 border-t pt-5 " + (instagram ? "justify-between mt-2" : "justify-end mt-auto")}>
        <Button variant="outline" className="w-24" onClick={() => go(parent)}>
          Cancel
        </Button>
        <Button
          className={instagram ? "w-[186px]" : "w-40"}
          disabled={!instagram && !!replyRuleError(options)}
          onClick={() => {
            setDraft({ ...p, variants: options })
            go(parent)
          }}
        >
          {instagram && <Check />}
          <span className="grow">Save options</span>
        </Button>
      </div>
    </>
  )
}
