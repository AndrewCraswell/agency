import { Button } from "@buildkitgg/shadcn/button"
import { Card, CardContent } from "@buildkitgg/shadcn/card"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Dialog, DialogContent, DialogTitle, DialogTrigger, DialogDescription } from "@buildkitgg/shadcn/dialog"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { NativeSelect, NativeSelectOption } from "@buildkitgg/shadcn/native-select"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { ArrowRight, Plus, Type, Pencil, Lock, Copy, Trash2 } from "lucide-react"
import { useState } from "react"
import { postTemplate, templateDraft, templateFields } from "../application/library"
import { ChannelMark } from "../compose/ChannelMark"
import { useOrganization } from "../context"
import { isVideoSource } from "../domain/media"
import type { Workspace, PostTemplate } from "../domain/model"
import { createPost } from "../domain/posts"
import { Choice } from "../ui/Choice"
import { useSurface } from "../ui/useSurface"
import { TemplateDraft } from "./TemplateDraft"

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
  const [current, setCurrent] = useState<PostTemplate>()
  const [activeTemplate, selectTemplate] = useState<PostTemplate>()
  const { item: using, visibility } = useSurface(activeTemplate)
  const [locked, lock] = useState(false)
  const [assetId, setAsset] = useState("")
  const [removing, remove] = useState(false)
  const [format, filter] = useState("All post types")
  const [source, pick] = useState("")
  const [title, name] = useState("")
  const [body, write] = useState("")
  const templates = brand.templates ?? []
  const submit = current ? "Update template" : "Add template"
  const examples = templates.filter((t) => format === "All post types" || t.format === format)
  const fields = templateFields({ body })
  const available = posts.filter((p) => p.workspaceId === brand.id && !p.video && p.channels.length)
  const images = data.media.filter((m) => m.workspaceId === brand.id && !isVideoSource(m.src))
  const accent = brand.colors?.[0]
  const original = available.find((p) => p.id === source)

  function makeDraft(template: PostTemplate) {
    const draft = templateDraft(brand.id, template, new Map())

    if (draft && !template.branding) {
      edit(draft)
    } else {
      selectTemplate(template)
    }
  }

  function start(template?: PostTemplate) {
    setCurrent(template)
    pick("")
    name(template?.title ?? "")
    write(template?.body ?? "")
    lock(!!template?.branding)
    setAsset(template?.asset ?? "")
    remove(false)
    toggle(true)
  }

  function apply(duplicate = false) {
    const base = current ?? postTemplate(original ?? createPost("Text", brand.id))
    const image = images.find((m) => m.id === assetId)
    const branding = locked && image && accent ? { name: brand.name, color: accent, logo: brand.logo } : undefined

    const entry = {
      ...base,
      title: title.trim(),
      body: body.trim(),
      branding: locked ? (current?.branding ?? branding) : undefined,
      asset: assetId,
      alt: assetId === base.asset ? base.alt : (image?.alt ?? ""),
      gallery: assetId === base.asset ? base.gallery : undefined
    }

    const added = duplicate ? { ...entry, id: crypto.randomUUID(), title: entry.title.slice(0, 145) + " copy" } : entry

    const changed =
      current && !duplicate ? templates.map((t) => (t.id === current.id ? entry : t)) : [...templates, added]

    update({ ...brand, templates: removing ? templates.filter((t) => t.id !== current?.id) : changed })
    filter("All post types")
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
          <Dialog open={open} onOpenChange={(v) => (v ? start() : toggle(false))}>
            <DialogTrigger render={<Button className="relative w-[213px] text-[13px]" />}>
              <Plus className="absolute left-3" />
              Create template
            </DialogTrigger>
            <DialogContent className="max-h-[85svh] overflow-y-auto">
              <DialogTitle>{current ? "Edit template" : "Create template"}</DialogTitle>
              <DialogDescription>
                Use braces for details that change, like {"{date}"}. Save changes in the brand kit to keep your edits.
              </DialogDescription>
              <form
                className="grid gap-4"
                onSubmit={(e) => {
                  e.preventDefault()
                  apply()
                }}
              >
                {!current && (
                  <Label>
                    Start from
                    <NativeSelect
                      value={source}
                      aria-label="Start from"
                      onChange={(e) => {
                        const value = e.target.value
                        const p = available.find((item) => item.id === value)
                        pick(value)
                        setAsset(p?.asset ?? "")
                        lock(false)
                        write(p?.body ?? "")
                        name(p?.title ?? "")
                      }}
                    >
                      <NativeSelectOption value="">Blank text post</NativeSelectOption>
                      {available.map((p) => (
                        <NativeSelectOption value={p.id} key={p.id}>
                          {p.title}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </Label>
                )}
                <Label className="grid gap-2">
                  Template name
                  <Input value={title} onChange={(e) => name(e.target.value)} maxLength={150} required />
                </Label>
                <Label className="grid gap-2">
                  Post text
                  <Textarea value={body} onChange={(e) => write(e.target.value)} maxLength={60000} required />
                </Label>
                <Label className="grid gap-2">
                  First image
                  <NativeSelect
                    value={assetId}
                    aria-label="First image"
                    onChange={(event) => {
                      setAsset(event.target.value)
                      lock(false)
                    }}
                  >
                    <NativeSelectOption value="">No image</NativeSelectOption>
                    {images.map((m) => (
                      <NativeSelectOption key={m.id} value={m.id}>
                        {m.name}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </Label>
                {!!assetId && (
                  <Label>
                    <Checkbox checked={locked} disabled={!accent && !current?.branding} onCheckedChange={lock} />
                    {accent || current?.branding
                      ? "Lock the brand name, color and logo on this image"
                      : "Choose a brand color to lock the design"}
                  </Label>
                )}
                {fields.length > 0 && (
                  <small>
                    Fill in {new Intl.ListFormat("en").format(fields.map((key) => key.replaceAll("_", " ")))} when using
                    this template.
                  </small>
                )}
                {current && (
                  <div className="flex justify-between">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={removing || !title.trim() || !body.trim()}
                      onClick={() => apply(true)}
                    >
                      <Copy />
                      Duplicate
                    </Button>
                    <Button type="button" variant="ghost" onClick={() => remove(!removing)}>
                      <Trash2 />
                      {removing ? "Keep template" : "Delete template"}
                    </Button>
                  </div>
                )}
                <Button
                  disabled={!title.trim() || !body.trim()}
                  type="submit"
                  variant={removing ? "destructive" : "default"}
                >
                  {removing ? "Confirm deletion" : submit}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>
      {using && (
        <TemplateDraft
          visibility={visibility}
          workspaceId={brand.id}
          template={using}
          close={() => selectTemplate(undefined)}
        />
      )}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-[19px] pt-[27px] pr-[6px]">
        {examples.map((t) => {
          const image = images.find((m) => m.id === t.asset)

          return (
            <Card key={t.id} className="group relative pt-[13px] pb-4 shadow-none border ring-0">
              {editable && (
                <Button
                  size="icon-sm"
                  variant="outline"
                  className="absolute right-5 top-5 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"
                  aria-label={"Edit " + t.title}
                  onClick={() => start(t)}
                >
                  <Pencil />
                </Button>
              )}
              <CardContent className="grid gap-[22px] px-[13px] min-w-0">
                {image ? (
                  <img src={image.src} alt={t.alt} className="aspect-[244/220] w-full rounded-lg object-cover" />
                ) : (
                  <div className="aspect-[244/220] bg-secondary text-foreground p-[10px] rounded-lg overflow-hidden">
                    <Type className="size-4 mb-1" />
                    <p className="text-[13px] leading-[18px] line-clamp-6">{t.body}</p>
                  </div>
                )}
                <h3 className="text-[17px] truncate px-[3px] mt-[5px]">
                  {t.branding && <Lock className="inline size-4 mr-1" aria-label="Locked brand design" />}
                  {t.title}
                </h3>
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
