import { Button } from "@buildkitgg/shadcn/button"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { toast } from "@buildkitgg/shadcn/toast"
import { ArrowLeft, CloudUpload, FolderPlus, RefreshCw } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { connectSource, importSourceFiles, latestImport, sourceConnected } from "../application/cloudImports"
import { useOrganization } from "../context"
import type { CloudFile, CloudProvider } from "../domain/cloudMedia"
import { isVideoSource, videoThumbnail } from "../domain/media"
import type { Workspace } from "../domain/model"
import { useSourceTransfer } from "./useSourceTransfer"

type CloudFilesProps = {
  workspace: Workspace
  provider: CloudProvider
  source?: CloudFile
  onBack: () => void
}

export function CloudFiles({ workspace, provider, source, onBack }: CloudFilesProps) {
  const { data, change, flush, now, openAsset } = useOrganization()
  const [selected, select] = useState(new Set(source ? [source.id] : []))
  const [query, search] = useState("")
  const [saving, save] = useState(false)
  const [issue, fail] = useState("")
  const heading = useRef<HTMLHeadingElement>(null)
  const connected = sourceConnected(workspace, provider)

  useEffect(() => heading.current?.focus(), [connected])

  const { choose, controls, transferring } = useSourceTransfer({
    workspaceId: workspace.id,
    provider,
    onSaved(files) {
      search("")
      select((prior) => new Set([...prior, ...files.map((file) => file.id)]))
    }
  })

  const busy = saving || transferring

  const files = (workspace.cloudLibrary?.files ?? [])
    .filter((file) => file.provider === provider && (!source || file.id === source.id))
    .map((file) => {
      const previous = latestImport(data.media, workspace.id, file)
      const imported = previous?.origin?.version === file.version

      return { file, previous, imported }
    })

  const rows = files.filter(({ file }) =>
    [file.folder, file.name].join(" ").toLowerCase().includes(query.trim().toLowerCase())
  )

  const chosen = files.filter(({ file, imported }) => selected.has(file.id) && !imported).map(({ file }) => file)
  const available = rows.filter((row) => !row.imported)
  const all = available.length > 0 && available.every(({ file }) => selected.has(file.id))
  const action = source ? "Reimport" : "Import"
  const count = !source && chosen.length ? " (" + chosen.length + ")" : ""

  function toggle(items: CloudFile[], checked: boolean) {
    const next = new Set(selected)

    for (const item of items) {
      if (checked) {
        next.add(item.id)
      } else {
        next.delete(item.id)
      }
    }

    select(next)
  }

  async function connect() {
    save(true)
    change(
      (w) => {
        const destination = w.workspaces.find((item) => item.id === workspace.id)

        if (destination) {
          connectSource(destination, provider)
        }
      },
      "Connected " + provider + " sandbox"
    )

    if (!(await flush())) {
      fail("Couldn’t save the connection. Try again.")
    }

    save(false)
  }

  async function importFiles() {
    save(true)

    const added = change(
      (w) => importSourceFiles(w, workspace.id, chosen, now.toISOString()),
      "Imported media from " + provider
    )

    if (!added?.length) {
      fail("The source changed. Select the files again.")
    } else if (!(await flush())) {
      fail("Couldn’t save these files. Try again.")
    } else {
      toast.add({ title: added.length === 1 ? "Saved to media library" : "Imported " + added.length + " files" })
      openAsset(added[0].id)
    }

    save(false)
  }

  return (
    <div className="grid min-w-0 gap-4 motion-safe:animate-reveal">
      <div className="flex items-center gap-3">
        <Button aria-label="Back to previous step" variant="outline" size="icon" disabled={busy} onClick={onBack}>
          <ArrowLeft />
        </Button>
        <div className="min-w-0">
          <h2 ref={heading} tabIndex={-1} className="outline-none">
            {provider} sandbox
          </h2>
          <small>Choose local files for {workspace.name}. No external account is connected.</small>
        </div>
      </div>
      {issue && (
        <p role="alert" className="text-destructive">
          {issue}
        </p>
      )}
      {!connected && (
        <Button disabled={busy} onClick={connect}>
          Connect sandbox
        </Button>
      )}
      {connected && (
        <>
          {!source && (
            <div className="flex flex-wrap items-center gap-2">
              <Input
                className="flex-1 min-w-40"
                type="search"
                aria-label="Search source files"
                placeholder="Find a file or folder"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              <Button disabled={busy} variant="outline" onClick={() => choose()}>
                <CloudUpload />
                Add files
              </Button>
              {["Google Drive", "Dropbox", "OneDrive"].includes(provider) && (
                <Button disabled={busy} variant="outline" onClick={() => choose(undefined, true)}>
                  <FolderPlus />
                  Add folder
                </Button>
              )}
            </div>
          )}
          {controls}
          {available.length > 1 && (
            <Label>
              <Checkbox
                checked={all}
                disabled={busy}
                onCheckedChange={(checked) =>
                  toggle(
                    available.map((row) => row.file),
                    checked
                  )
                }
              />
              Select all matching files
            </Label>
          )}
          {!rows.length && (
            <output className="py-8 text-center text-muted-foreground">
              {query ? "No matching files." : "Choose photos or videos from a synced folder on this device."}
            </output>
          )}
          <div className="max-h-[min(225px,40svh)] overflow-y-auto divide-y">
            {rows.map(({ file, previous, imported }) => (
              <div key={file.id} className="flex items-center gap-3 py-3 px-1">
                <Label className="flex-1 gap-3 min-w-0">
                  <Checkbox
                    aria-label={"Select " + file.name}
                    disabled={busy || imported}
                    checked={!imported && selected.has(file.id)}
                    onCheckedChange={(checked) => toggle([file], checked)}
                  />
                  {isVideoSource(file.src) ? (
                    <video
                      aria-hidden
                      muted
                      src={videoThumbnail(file.src)}
                      className="size-12 rounded-lg object-cover"
                    />
                  ) : (
                    <img alt="" src={file.src} className="size-12 rounded-lg object-cover" />
                  )}
                  <span className="min-w-0 grid gap-1">
                    <span title={file.name} className="truncate">
                      {file.name}
                    </span>
                    <small className="truncate">
                      {file.folder && file.folder + " / "}Version {file.version}
                      {imported && " imported"}
                      {previous && !imported && " available"}
                    </small>
                  </span>
                </Label>
                <Button
                  disabled={busy}
                  variant="outline"
                  size="sm"
                  aria-label={"Update source for " + file.name}
                  onClick={() => choose(file)}
                >
                  <RefreshCw />
                  <span className="max-sm:hidden">Update source</span>
                </Button>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between gap-3 border-t pt-4">
            <small className="max-w-72">
              Importing saves a copy. Existing posts and earlier versions stay unchanged.
            </small>
            <Button disabled={busy || !chosen.length} onClick={importFiles}>
              {saving ? "Saving…" : action + count}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
