import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import {
  Combobox,
  ComboboxInput,
  ComboboxTrigger,
  ComboboxContent,
  ComboboxList,
  ComboboxItem,
  ComboboxEmpty
} from "@buildkitgg/shadcn/combobox"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { CircleCheck, ImagePlus } from "lucide-react"
import { canPublishNow } from "../application/immediate"
import { saveTemplate } from "../application/library"
import { ProviderIcon } from "../connections/BlogSites"
import { useOrganization } from "../context"
import { chooseSite } from "../domain/article"
import { workspaceZone } from "../domain/clock"
import { zoneName } from "../domain/dates"
import { canManage } from "../domain/identity"
import { sites } from "../domain/model"
import { Choice } from "../ui/Choice"
import { BlogPicker } from "./BlogPicker"
import { usePostAccess } from "./usePostAccess"

export function ArticleDetails({ onCover }: { onCover: () => void }) {
  const { draft: p, edit, data, setDraft, change, now, account } = useOrganization()
  const { contributor } = usePostAccess()
  const site = p.channels[0]
  const cms = site === "Webflow"
  const workspace = data.workspaces.find((c) => c.id === p.workspaceId)
  const accounts = data.accounts.filter((a) => a.workspaceId === p.workspaceId && a.platform === site)
  const destination = p.variants.accountId ? accounts.find((a) => a.id === p.variants.accountId) : accounts[0]
  const zone = zoneName(now, workspaceZone(data.preferences, p.workspaceId))

  const articles = data.posts.filter(
    (q) => q.workspaceId === p.workspaceId && q.format === "Article" && q.channels.includes(site)
  )

  const fields = [
    ["author", "Author"],
    ["tags", "Tags"]
  ]

  const address = data.preferences[site + "-site-" + p.workspaceId] || workspace?.site
  const saved = workspace?.templates?.some((t) => t.format === "Article" && t.title === p.title && t.body === p.body)

  function template() {
    change((w) => saveTemplate(w, p), "Saved to post templates")
  }

  return (
    <aside data-motion="panel" className="bg-muted pl-[31px] pr-[33px] py-8 border-l">
      <div className="flex items-center justify-between">
        <h2 className="text-[21px] font-bold">Article details</h2>
        <Badge variant="secondary" className="min-w-[104px] h-[25px] rounded-md">
          {destination?.state || "Draft only"}
        </Badge>
      </div>
      <div className="grid gap-2 mt-5">
        <b className="text-[13px]">Publish to</b>
        <div className="grid grid-cols-[40px_minmax(0,1fr)] gap-3 items-center p-3 rounded-xl bg-card border h-[77px] [&>span]:size-10">
          <ProviderIcon platform={site || "Blog"} />
          <div className="grid [&_[data-slot=native-select-wrapper]]:w-full [&_select]:w-full [&_select]:h-7 [&_select]:bg-transparent [&_select]:border-transparent [&_select]:shadow-none [&_select]:pl-0 [&_select]:font-semibold [&_select]:text-[15px]">
            <Choice
              label="Publish to"
              value={site ?? ""}
              options={sites}
              onChange={(channel) => setDraft(chooseSite(p, channel))}
            />
            <small className="truncate">{address}</small>
          </div>
        </div>
      </div>
      <div className="grid gap-7 mt-7">
        <BlogPicker key={site} accounts={accounts.filter((a) => ["Connected", "Sample"].includes(a.state))} />
        {fields.map(([key, label]) => {
          const options = [...new Set(articles.map((q) => q.variants[key]).filter(Boolean))]

          return (
            <div key={key} className="grid gap-2">
              <Label htmlFor={"article-" + key} className="text-[13px] font-semibold">
                {label}
              </Label>
              <Combobox
                items={options}
                inputValue={p.variants[key] ?? ""}
                onInputValueChange={(value, details) => {
                  if (details.reason === "input-change" || details.reason === "item-press") {
                    setDraft({ ...p, variants: { ...p.variants, [key]: value } })
                  }
                }}
              >
                <div className="relative">
                  <ComboboxInput
                    id={"article-" + key}
                    showTrigger={false}
                    className="h-10 bg-card shadow-none pr-9 font-normal"
                  />
                  <ComboboxTrigger
                    aria-label={"Show suggestions for " + label.toLowerCase()}
                    className="absolute right-1 top-1 grid size-8 place-items-center rounded-md hover:bg-muted"
                  />
                </div>
                <ComboboxContent>
                  <ComboboxEmpty>
                    {key === "author" ? "Enter the author’s name." : "Separate tags with commas."}
                  </ComboboxEmpty>
                  <ComboboxList>
                    {(value: string) => (
                      <ComboboxItem key={value} value={value}>
                        {value}
                      </ComboboxItem>
                    )}
                  </ComboboxList>
                </ComboboxContent>
              </Combobox>
            </div>
          )
        })}
      </div>
      <Button className="w-full text-[13px] mt-[34px] shadow-none font-semibold" variant="outline" onClick={onCover}>
        <ImagePlus />
        <span className="grow">{p.asset ? "Change cover" : "Add an optional cover"}</span>
      </Button>
      <div className="border-t pt-7 mt-[34px]">
        {cms && !contributor ? (
          <>
            <h3 className="text-[17px] mt-1">Publishing</h3>
            <Tabs
              value="draft"
              className="mt-5"
              onValueChange={(mode) => {
                if (mode === "publish") {
                  edit(p, "06.02")
                }
              }}
            >
              <TabsList className="w-full bg-foreground/4" aria-label="Publishing mode">
                <TabsTrigger value="draft">Save draft</TabsTrigger>
                <TabsTrigger value="publish" disabled={!import.meta.env.DEV || !canPublishNow(data, p)}>
                  Publish now
                </TabsTrigger>
              </TabsList>
            </Tabs>
            <p className="text-muted-foreground mt-9">
              Live delivery is off. You can simulate publishing after review.
            </p>
          </>
        ) : (
          <>
            <Button
              variant="ghost"
              className="justify-start w-full text-left p-0 gap-3.5 h-auto whitespace-normal font-semibold"
              onClick={() => edit(p, "04.04")}
            >
              <span className="grid place-items-center bg-secondary text-primary size-[38px] rounded-lg">
                <CircleCheck />
              </span>
              <span className="grid gap-1">
                Client sign-off{" "}
                <small className="font-normal text-[13px]">Review the full article before scheduling.</small>
              </span>
            </Button>
            {!contributor && (
              <>
                <div className="mt-9 grid gap-2.5">
                  <Label className="grid gap-2.5 text-[13px] font-semibold">
                    After approval
                    <Input
                      type="datetime-local"
                      className="bg-card shadow-none h-10 font-normal"
                      value={p.date}
                      onChange={(e) => setDraft({ ...p, date: e.target.value })}
                    />
                  </Label>
                  <div className="flex items-center justify-between mt-2.5">
                    <Button
                      variant="link"
                      aria-label="Publishing options"
                      title={"Publishing options in " + zone}
                      className="px-0 text-muted-foreground text-[13px] font-normal"
                      onClick={() => edit(p, "04.05")}
                    >
                      {zone}
                    </Button>
                    <Button
                      variant="link"
                      className="text-[13px] mr-7"
                      disabled={
                        !canManage(account.session) || !p.title.trim() || !p.body.trim() || saved || !p.channels.length
                      }
                      onClick={template}
                    >
                      {saved ? "Template saved" : "Save as template"}
                    </Button>
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </aside>
  )
}
