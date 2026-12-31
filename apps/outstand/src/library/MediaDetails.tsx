import { Button } from "@buildkitgg/shadcn/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter
} from "@buildkitgg/shadcn/dialog"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { toast } from "@buildkitgg/shadcn/toast"
import { useState, useId } from "react"
import type { Asset } from "../adapters/upload"
import { describeMedia, mediaTags, tagLimit } from "../application/library"
import { useOrganization } from "../context"
import { canSchedule } from "../domain/identity"
import { isVideoSource } from "../domain/media"
import type { SurfaceVisibility } from "../ui/useSurface"
import { CloudFiles } from "./CloudFiles"

export function MediaDetails({
  asset,
  onClose,
  visibility
}: {
  visibility: SurfaceVisibility
  asset: Asset
  onClose: () => void
}) {
  const { nameOf, data, account, change, flush } = useOrganization()
  const canEdit = canSchedule(account.session)
  const workspace = data.workspaces.find((item) => item.id === asset.workspaceId)
  const origin = asset.origin
  const source = workspace?.cloudLibrary?.files.find((file) => file.id === origin?.id)
  const [browsing, browse] = useState(false)
  const [name, rename] = useState(asset.name)
  const [folder, move] = useState(asset.folder ?? "")
  const [tags, tag] = useState(asset.tags?.join(", ") ?? "")
  const [alt, describe] = useState(asset.alt)
  const [saving, setSaving] = useState(false)
  const list = useId()
  const video = isVideoSource(asset.src)

  const folders = [
    ...new Set(
      data.media.filter((m) => m.workspaceId === asset.workspaceId).flatMap((m) => (m.folder ? [m.folder] : []))
    )
  ]

  const labels = mediaTags(tags)
  const invalid = tagLimit(labels)

  async function save() {
    if (!canEdit) {
      return
    }

    setSaving(true)
    change((w) => describeMedia(w, asset, { name, folder, labels, alt }), "Updated media details")

    if (await flush()) {
      toast.add({ title: "Media details saved" })
      onClose()
    }

    setSaving(false)
  }

  return (
    <Dialog
      {...visibility}
      onOpenChange={(v) => {
        if (!v && !saving) {
          onClose()
        }
      }}
    >
      <DialogContent className="sm:max-w-[790px] p-7 gap-6 max-h-[90svh] overflow-auto">
        <DialogHeader>
          <DialogTitle>Media details</DialogTitle>
          <DialogDescription>{nameOf(asset.workspaceId)}</DialogDescription>
        </DialogHeader>
        {browsing && workspace && source ? (
          <CloudFiles workspace={workspace} source={source} provider={source.provider} onBack={() => browse(false)} />
        ) : (
          <form
            data-motion="reveal"
            className="grid gap-6"
            onSubmit={(e) => {
              e.preventDefault()
              void save()
            }}
          >
            <div className="grid min-w-0 gap-6 sm:grid-cols-[1fr_1.1fr]">
              <div className="grid gap-3 min-w-0 content-start">
                <div className="rounded-xl bg-muted overflow-hidden grid place-items-center">
                  {video ? (
                    <video
                      muted
                      controls
                      preload="metadata"
                      className="max-h-96"
                      aria-label={asset.name}
                      src={asset.src}
                    />
                  ) : (
                    <img src={asset.src} className="max-h-96 object-contain" alt={asset.alt || asset.name} />
                  )}
                </div>
                {origin && (
                  <div className="grid gap-1.5 p-3 rounded-lg border min-w-0">
                    <h3>{origin.provider}</h3>
                    <span className="truncate text-sm" title={origin.name}>
                      {origin.folder && origin.folder + " / "}
                      {origin.name}
                    </span>
                    <small>
                      Imported version {origin.version} on {new Date(origin.importedAt).toLocaleDateString()}
                    </small>
                    {canEdit && import.meta.env.DEV && source && (
                      <Button className="mt-1" type="button" variant="outline" size="sm" onClick={() => browse(true)}>
                        View source
                      </Button>
                    )}
                  </div>
                )}
              </div>
              <fieldset disabled={!canEdit || saving} className="grid gap-5 min-w-0">
                <Label className="grid gap-2">
                  Name
                  <Input value={name} onChange={(e) => rename(e.target.value)} maxLength={150} required />
                </Label>
                <Label className="grid gap-2">
                  Folder
                  <Input
                    list={list}
                    value={folder}
                    placeholder="Choose or name a folder"
                    maxLength={250}
                    onChange={(e) => move(e.target.value)}
                  />
                </Label>
                <datalist id={list}>
                  {folders.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </datalist>
                <Label className="grid gap-2">
                  Tags
                  <Input
                    value={tags}
                    placeholder="Separate tags with commas"
                    onChange={(e) => tag(e.target.value)}
                    aria-invalid={invalid}
                  />
                </Label>
                {invalid && <small role="alert">Use up to 20 tags with 40 characters each.</small>}
                <Label className="grid gap-2">
                  {video ? "Video description" : "Alt text"}
                  <Textarea value={alt} maxLength={60000} onChange={(e) => describe(e.target.value)} />
                </Label>
              </fieldset>
            </div>
            <DialogFooter>
              <Button variant="outline" disabled={saving} type="button" onClick={onClose}>
                {canEdit ? "Cancel" : "Close"}
              </Button>
              {canEdit && (
                <Button type="submit" disabled={saving || invalid || !name.trim()}>
                  {saving ? "Saving…" : "Save changes"}
                </Button>
              )}
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
