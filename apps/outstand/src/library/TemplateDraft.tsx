import { Button } from "@buildkitgg/shadcn/button"
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@buildkitgg/shadcn/dialog"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { Lock } from "lucide-react"
import { useState } from "react"
import { templateDraft, templateFields } from "../application/library"
import { useOrganization } from "../context"
import type { PostTemplate } from "../domain/model"
import type { SurfaceVisibility } from "../ui/useSurface"
import { contrast } from "./contrast"
import { useMediaUpload } from "./useMediaUpload"

async function loadImage(src: string) {
  const image = new Image()
  image.src = src
  await image.decode()

  return image
}

async function artwork(brand: NonNullable<PostTemplate["branding"]>, source: string, logo?: string) {
  const image = await loadImage(source)
  const mark = logo ? await loadImage(logo) : undefined
  const canvas = document.createElement("canvas")
  canvas.width = 1200
  canvas.height = 1200
  const ctx = canvas.getContext("2d")

  if (!ctx) {
    throw new Error("Canvas unavailable")
  }

  const scale = Math.max(1200 / image.width, 1040 / image.height)
  const width = image.width * scale
  const height = image.height * scale
  ctx.fillStyle = brand.color
  ctx.fillRect(0, 0, 1200, 1200)
  ctx.drawImage(image, (1200 - width) / 2, (1040 - height) / 2, width, height)
  ctx.fillRect(0, 1040, 1200, 160)

  if (mark) {
    const ratio = 108 / Math.max(mark.width, mark.height)
    ctx.drawImage(
      mark,
      100 - (mark.width * ratio) / 2,
      1120 - (mark.height * ratio) / 2,
      mark.width * ratio,
      mark.height * ratio
    )
  }

  ctx.fillStyle = contrast(brand.color)
  ctx.font = "bold 54px sans-serif"
  ctx.textBaseline = "middle"
  ctx.fillText(brand.name, mark ? 184 : 48, 1120, mark ? 960 : 1104)

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"))

  if (!blob) {
    throw new Error("Image export failed")
  }

  return new File([blob], "Brand graphic.png", { type: blob.type })
}

export function TemplateDraft({
  visibility,
  template,
  workspaceId,
  close
}: {
  visibility: SurfaceVisibility
  template: PostTemplate
  workspaceId: string
  close: () => void
}) {
  const { data, edit } = useOrganization()
  const [fields, set] = useState(new Map<string, string>())
  const [drawing, draw] = useState(false)
  const [failure, fail] = useState(false)
  const names = templateFields(template)
  const draft = templateDraft(workspaceId, template, fields)
  const { branding } = template
  const source = (id?: string) => data.media.find((m) => m.id === id && m.workspaceId === workspaceId)?.src
  const image = source(template.asset)
  const logo = source(branding?.logo)

  const { saveFile, controls, busy } = useMediaUpload({
    workspaceId,
    folder: "Brand graphics",
    photosOnly: true,
    onSaved(item) {
      if (draft && branding) {
        edit({ ...draft, asset: item.id, alt: [draft.alt, branding.name].filter(Boolean).join(". ").slice(0, 60000) })
      }
    }
  })

  async function start() {
    if (!draft || busy || drawing) {
      return
    }

    if (!branding) {
      edit(draft)

      return
    }

    fail(false)
    draw(true)

    try {
      if (!image || (branding.logo && !logo)) {
        throw new Error("Missing artwork")
      }

      await saveFile(await artwork(branding, image, logo))
    } catch {
      fail(true)
    } finally {
      draw(false)
    }
  }

  return (
    <Dialog
      {...visibility}
      onOpenChange={(open) => {
        if (!open && !drawing && !busy) {
          close()
        }
      }}
    >
      <DialogContent className="max-h-[85svh] overflow-y-auto">
        <DialogTitle>{template.title}</DialogTitle>
        <DialogDescription>Personalize this post. Changes apply only to your new draft.</DialogDescription>
        <fieldset className="grid min-w-0 gap-3" disabled={busy || drawing}>
          {branding && (
            <div className="flex gap-4 items-center">
              <div
                className="w-36 shrink-0 rounded-lg overflow-hidden"
                style={{ backgroundColor: branding.color, color: contrast(branding.color) }}
              >
                <img src={image} alt={template.alt} className="aspect-[1200/1040] w-full object-cover" />
                <div className="px-1 h-5 flex gap-1 items-center text-[7px] font-bold">
                  {logo && <img className="size-3 object-contain" src={logo} alt="" />}
                  <span className="truncate">{branding.name}</span>
                </div>
              </div>
              <p className="text-sm">
                <Lock className="size-4 mb-2" />
                The brand name, color and logo are locked into a new square image. The original stays in your library.
              </p>
            </div>
          )}
          <p className="bg-muted p-3 rounded-lg whitespace-pre-wrap max-h-40 overflow-auto break-words">
            {draft?.body ?? template.body}
          </p>
          {names.map((name) => (
            <Label key={name} className="grid gap-1 capitalize">
              {name.replaceAll("_", " ")}
              <Input
                value={fields.get(name) ?? ""}
                maxLength={1000}
                onChange={(e) => set(new Map(fields).set(name, e.target.value))}
              />
            </Label>
          ))}
          {!draft && names.every((name) => fields.get(name)?.trim()) && (
            <p role="alert">Shorten the post to 60,000 characters.</p>
          )}
          {failure && <p role="alert">Couldn’t prepare the image. Check the template artwork and try again.</p>}
          <Button onClick={start} disabled={!draft || busy || drawing}>
            {drawing || busy ? "Preparing draft…" : "Create draft"}
          </Button>
        </fieldset>
        {controls}
      </DialogContent>
    </Dialog>
  )
}
