import { Button } from "@buildkitgg/shadcn/button"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { Switch } from "@buildkitgg/shadcn/switch"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { FlaskConical, Plus } from "lucide-react"
import { useState } from "react"
import { rulePreview } from "../application/replySuggestions"
import { useOrganization } from "../context"
import { classifyMessage } from "../domain/conversation"
import { canSchedule } from "../domain/identity"
import type { Post } from "../domain/model"
import { needsReplyReview, replyRuleError, replySentiments } from "../domain/replyRules"
import { Choice } from "../ui/Choice"
import { Disclosure } from "../ui/Disclosure"

type Props = {
  options: Post["variants"]
  onChange: (options: Post["variants"]) => void
}

export function ReplyRuleFields({ options, onChange }: Props) {
  const { account, data, draft } = useOrganization()
  const [example, setExample] = useState("")
  const [testing, setTesting] = useState(false)
  const brand = data.workspaces.find((item) => item.id === draft.workspaceId)
  const required = data.preferences[draft.workspaceId + "Review suggested auto-replies"] === "yes"
  const suggested = options.replyType === "Suggested reply"
  const review = needsReplyReview(options, required)
  const enabled = options.auto === "on"
  const invalid = replyRuleError(options)
  const preview = brand && rulePreview(brand, options, example, "Sam", required)

  function update(key: string, value: string) {
    onChange({ ...options, [key]: value })
  }

  if (!canSchedule(account.session)) {
    return <p className="border-t pt-5 text-muted-foreground">An editor or admin can set auto-replies for this post.</p>
  }

  return (
    <>
      <Label className="flex items-start justify-between border-t pt-7">
        <span className="grid gap-2">
          Auto-replies
          <small className="font-normal text-[13px]">Only for matching comments on this post</small>
        </span>
        <Switch aria-label="Auto-replies" checked={enabled} onCheckedChange={(v) => update("auto", v ? "on" : "off")} />
      </Label>
      {enabled && (
        <div className="grid gap-5 mt-3 sm:mt-6">
          <Label className="grid gap-2">
            When the comment contains
            <Input
              className="h-10"
              placeholder="Separate keywords with commas"
              maxLength={500}
              value={options.keywords ?? ""}
              onChange={(e) => update("keywords", e.target.value)}
            />
          </Label>
          <Tabs value={options.replyType ?? "Fixed reply"} onValueChange={(v) => update("replyType", v)}>
            <TabsList className="w-full max-w-[350px]" aria-label="Reply type">
              {["Fixed reply", "Suggested reply"].map((mode) => (
                <TabsTrigger key={mode} value={mode}>
                  {mode}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <div className="grid gap-2 sm:mt-2">
            <Textarea
              className="min-h-[104px] sm:min-h-[116px] p-4 resize-none rounded-xl shadow-none"
              value={options.reply ?? ""}
              maxLength={2000}
              aria-label="Reply text"
              placeholder="Write what the customer should see"
              onChange={(e) => update("reply", e.target.value)}
            />
            {suggested && <small>We’ll adapt the greeting and wording to {brand?.name}’s voice.</small>}
          </div>
          <div className="grid gap-2">
            <Label className="gap-3 font-normal">
              <Checkbox
                checked={review}
                disabled={suggested && required}
                onCheckedChange={(v) => update("reviewReplies", v ? "on" : "off")}
              />
              Review replies before sending
            </Label>
            {suggested && required && <small>This workspace requires review for suggested replies.</small>}
          </div>
          {options.replyCondition === undefined ? (
            <Button variant="secondary" className="text-[13px]" onClick={() => update("replyCondition", "Keyword")}>
              <Plus />
              <span className="grow">Add a sentiment or keyword rule</span>
            </Button>
          ) : (
            <div className="grid gap-2">
              <small>
                {options.keywords?.trim() ? "The comment must also match this condition." : "Match this condition."}
              </small>
              <div className="flex flex-wrap gap-2">
                <Choice
                  label="Additional condition"
                  value={options.replyCondition}
                  options={["Keyword", ...replySentiments]}
                  onChange={(v) => update("replyCondition", v)}
                />
                <Button
                  variant="outline"
                  onClick={() => {
                    const next = { ...options }
                    delete next.replyCondition
                    delete next.replyKeyword
                    onChange(next)
                  }}
                >
                  Remove rule
                </Button>
              </div>
              {options.replyCondition === "Keyword" && (
                <Input
                  aria-label="Additional keyword"
                  placeholder="Enter a second keyword"
                  maxLength={500}
                  value={options.replyKeyword ?? ""}
                  onChange={(e) => update("replyKeyword", e.target.value)}
                />
              )}
            </div>
          )}
          {invalid && (
            <p role="alert" className="text-destructive text-sm">
              {invalid}
            </p>
          )}
          <div className="flex items-center justify-between gap-3">
            <small>Simulation only. No live replies.</small>
            <Button variant="outline" size="sm" aria-expanded={testing} onClick={() => setTesting(!testing)}>
              <FlaskConical /> Test rule
            </Button>
          </div>
          <Disclosure open={testing}>
            <section className="grid gap-3 rounded-xl bg-muted p-4" aria-label="Rule preview">
              <Label className="grid gap-2">
                Sample comment from Sam
                <Input value={example} onChange={(e) => setExample(e.target.value)} maxLength={2000} />
              </Label>
              {!invalid && example.trim() && (
                <output className="grid gap-2 wrap-anywhere text-sm">
                  <strong>{classifyMessage(example)}</strong>
                  {preview ? (
                    <>
                      <span>
                        {preview.review ? "Would wait for your approval" : "Would reply automatically in the simulator"}
                      </span>
                      <span className="bg-card p-3 rounded-lg whitespace-pre-wrap">{preview.reply}</span>
                    </>
                  ) : (
                    "No match. This comment wouldn’t get a reply."
                  )}
                </output>
              )}
            </section>
          </Disclosure>
        </div>
      )}
    </>
  )
}
