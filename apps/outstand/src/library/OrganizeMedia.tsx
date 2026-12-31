import { Button } from "@buildkitgg/shadcn/button"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@buildkitgg/shadcn/dialog"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { NativeSelect, NativeSelectOption } from "@buildkitgg/shadcn/native-select"
import { toast } from "@buildkitgg/shadcn/toast"
import { FolderInput } from "lucide-react"
import { useState } from "react"
import type { Asset } from "../adapters/upload"
import { mediaTags, organizeMedia } from "../application/library"
import { useOrganization } from "../context"
import { ResultPages } from "../ui/ResultPages"

export function OrganizeMedia({ files }: { files: Asset[] }) {
  const { nameOf } = useOrganization()
  const [open, toggle] = useState(false)
  const [chosen, choose] = useState("")
  const workspaces = [...new Set(files.map((m) => m.workspaceId))]
  const workspace = workspaces.includes(chosen) ? chosen : workspaces[0]

  return (
    <Dialog open={open} onOpenChange={toggle}>
      <DialogTrigger render={<Button variant="ghost" size="sm" className="h-7" />}>
        <FolderInput />
        Organize
      </DialogTrigger>
      <DialogContent className="max-h-[85svh] overflow-y-auto">
        <DialogTitle>Organize files</DialogTitle>
        <DialogDescription>Move files or add tags without changing posts that use them.</DialogDescription>
        {workspaces.length > 1 && (
          <NativeSelect value={workspace} aria-label="Workspace" onChange={(e) => choose(e.target.value)}>
            {workspaces.map((id) => (
              <NativeSelectOption key={id} value={id}>
                {nameOf(id)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
        <Selection
          key={workspace}
          files={files.filter((m) => m.workspaceId === workspace)}
          workspace={workspace}
          close={() => toggle(false)}
        />
      </DialogContent>
    </Dialog>
  )
}

function Selection({ files, workspace, close }: { files: Asset[]; workspace: string; close: () => void }) {
  const { change, flush, data } = useOrganization()
  const [ids, select] = useState(new Set<string>())
  const [tags, tag] = useState("")
  const [folder, move] = useState("")
  const [clear, reset] = useState(false)
  const [busy, wait] = useState(false)
  const [issue, fail] = useState("")

  const folders = [
    ...new Set(
      data.media
        .filter((m) => m.workspaceId === workspace)
        .map((m) => m.folder)
        .filter(Boolean)
    )
  ]

  const labels = mediaTags(tags)
  const all = files.every((m) => ids.has(m.id))

  async function apply() {
    const target = clear ? "" : folder.trim() || undefined
    const changed = change((w) => organizeMedia(w.media, workspace, ids, target, labels), "Organized media")

    if (!changed) {
      fail("Check your selection. Each file can have up to 20 tags of 40 characters each.")

      return
    }

    wait(true)

    if (await flush()) {
      toast.add({ title: ids.size === 1 ? "File updated" : ids.size + " files updated" })
      close()
    } else {
      fail("Couldn’t save your changes. Try again.")
    }

    wait(false)
  }

  return (
    <fieldset className="grid gap-4 min-w-0" disabled={busy}>
      <Label>
        <Checkbox
          checked={all}
          indeterminate={!all && ids.size > 0}
          onCheckedChange={(v) => select(new Set(v ? files.map((m) => m.id) : []))}
        />
        Select all ({files.length})
      </Label>
      <div className="max-h-52 overflow-auto border rounded-lg p-2">
        <ResultPages items={files} label="File selection pages">
          {(items) =>
            items.map((m) => (
              <Label key={m.id} className="flex gap-3 p-2 rounded-md hover:bg-muted">
                <Checkbox
                  checked={ids.has(m.id)}
                  onCheckedChange={(v) => {
                    const next = new Set(ids)

                    if (v) {
                      next.add(m.id)
                    } else {
                      next.delete(m.id)
                    }

                    select(next)
                  }}
                />
                <span className="min-w-0 truncate">{m.name}</span>
                <small className="ml-auto truncate">{m.folder}</small>
              </Label>
            ))
          }
        </ResultPages>
      </div>
      <Label className="grid gap-2">
        Move to folder
        <Input
          list="media-folders"
          disabled={clear}
          placeholder="Keep current folders"
          value={folder}
          onChange={(e) => move(e.target.value)}
          maxLength={250}
        />
      </Label>
      <datalist id="media-folders">
        {folders.map((f) => (
          <option key={f} value={f}>
            {f}
          </option>
        ))}
      </datalist>
      <Label>
        <Checkbox checked={clear} onCheckedChange={reset} />
        Remove from folders
      </Label>
      <Label className="grid gap-2">
        Add tags
        <Input value={tags} placeholder="Separate tags with commas" onChange={(e) => tag(e.target.value)} />
      </Label>
      {issue && (
        <p className="text-destructive" role="alert">
          {issue}
        </p>
      )}
      <Button onClick={apply} disabled={!ids.size || (!clear && !folder.trim() && !labels.length)}>
        {busy ? "Saving…" : "Update selected files (" + ids.size + ")"}
      </Button>
    </fieldset>
  )
}
