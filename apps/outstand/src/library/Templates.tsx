import { Button } from "@buildkitgg/shadcn/button"
import { Card, CardContent } from "@buildkitgg/shadcn/card"
import { Dialog, DialogContent, DialogTitle, DialogTrigger, DialogDescription } from "@buildkitgg/shadcn/dialog"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { NativeSelect, NativeSelectOption } from "@buildkitgg/shadcn/native-select"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { ArrowRight, Plus, Type } from "lucide-react"
import { useState } from "react"
import { ChannelMark } from "../compose/ChannelMark"
import { useOrganization } from "../context"
import type { Workspace, PostTemplate } from "../domain/model"
import { createPost } from "../domain/posts"
import { Choice } from "../ui/Choice"

export function Templates({
  brand,
  update,
  editable
}: {
  brand: Workspace
  update: (workspace: Workspace) => void
  editable: boolean
}) {
  const { edit, posts, data } = useOrganization()
  const [open, toggle] = useState(false)
  const [format, filter] = useState("All post types")
  const [source, pick] = useState("")
  const [title, name] = useState("")
  const [body, write] = useState("")
  const templates = brand.templates ?? []
  const examples = templates.filter((t) => format === "All post types" || t.format === format)
  const available = posts.filter((p) => p.workspaceId === brand.id && !p.video)

  function makeDraft(t: PostTemplate) {
    edit({
      ...createPost(t.format, brand.id, t.title, t.body),
      channels: t.channels,
      asset: t.asset,
      alt: t.alt,
      gallery: t.gallery
    })
  }

  function add() {
    const p = available.find((post) => post.id === source) ?? createPost("Text", brand.id)

    const entry = {
      id: crypto.randomUUID(),
      title: title.trim(),
      body: body.trim(),
      channels: p.channels,
      asset: p.asset,
      alt: p.alt,
      gallery: p.gallery,
      format: p.format
    }

    update({ ...brand, templates: [...templates, entry] })
    filter("All post types")
    pick("")
    name("")
    write("")
    toggle(false)
  }

  return (
    <>
      <div className="flex items-center gap-[25px] pt-[19px]">
        <h2 className="grow text-[22px]">Post templates</h2>
        <div className="[&_[data-slot=native-select-wrapper]]:w-[218px]">
          <Choice
            label="Post type"
            value={format}
            options={["All post types", "Social", "Text", "Article"]}
            onChange={filter}
          />
        </div>
        {editable && (
          <Dialog open={open} onOpenChange={toggle}>
            <DialogTrigger render={<Button className="relative w-[213px] text-[13px]" />}>
              <Plus className="absolute left-3" />
              Create template
            </DialogTrigger>
            <DialogContent>
              <DialogTitle>Create template</DialogTitle>
              <DialogDescription>
                Start from a post or write a text template. Save changes in the brand kit to keep it.
              </DialogDescription>
              <form
                className="grid gap-4"
                onSubmit={(e) => {
                  e.preventDefault()
                  add()
                }}
              >
                <Label>
                  Start from
                  <NativeSelect
                    value={source}
                    aria-label="Start from"
                    onChange={(e) => {
                      const value = e.target.value
                      const p = available.find((item) => item.id === value)
                      pick(value)
                      write(p?.body ?? "")
                      name(p?.title ?? "")
                    }}
                  >
                    <NativeSelectOption value="">Blank text post</NativeSelectOption>
                    {available
                      .filter((p) => p.channels.length)
                      .map((p) => (
                        <NativeSelectOption value={p.id} key={p.id}>
                          {p.title}
                        </NativeSelectOption>
                      ))}
                  </NativeSelect>
                </Label>
                <Label className="grid gap-2">
                  Template name
                  <Input value={title} onChange={(e) => name(e.target.value)} maxLength={150} required />
                </Label>
                <Label className="grid gap-2">
                  Post text
                  <Textarea value={body} onChange={(e) => write(e.target.value)} maxLength={60000} required />
                </Label>
                <Button disabled={!title.trim() || !body.trim()} type="submit">
                  Add template
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>
      <section className="grid grid-cols-4 gap-[19px] pt-[27px] pr-[6px]">
        {examples.map((t) => {
          const image = data.media.find((m) => m.id === t.asset)

          return (
            <Card key={t.id} className="pt-[13px] pb-4 shadow-none border ring-0">
              <CardContent className="grid gap-[22px] px-[13px] min-w-0">
                {image ? (
                  <img src={image.src} alt={t.alt} className="aspect-[244/220] w-full rounded-lg object-cover" />
                ) : (
                  <div className="aspect-[244/220] bg-secondary text-foreground p-[10px] rounded-lg overflow-hidden">
                    <Type className="size-4 mb-1" />
                    <p className="text-[13px] leading-[18px] line-clamp-6">{t.body}</p>
                  </div>
                )}
                <h3 className="text-[17px] truncate px-[3px] mt-[5px]">{t.title}</h3>
                <p className="h-[52px] pl-[3px] pr-5 line-clamp-2 text-muted-foreground">{t.description || t.body}</p>
                <div className="flex gap-1 pl-[3px]">
                  {t.channels.map((c) => (
                    <ChannelMark key={c} channel={c} />
                  ))}
                </div>
                <Button className="relative mx-[2px] text-[13px]" variant="secondary" onClick={() => makeDraft(t)}>
                  <ArrowRight className="absolute left-3" />
                  Use template
                </Button>
              </CardContent>
            </Card>
          )
        })}
      </section>
      {!examples.length && <p>No templates of this type yet.</p>}
    </>
  )
}
