import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import {
  Pin,
  Upload,
  Folder,
  FolderInput,
  Images,
  HardDrive,
  Image,
  Cloud,
  Palette,
  PenTool,
  Search
} from "lucide-react"
import { useState } from "react"
import { matchesMedia } from "../application/library"
import { useOrganization } from "../context"
import { canSchedule } from "../domain/identity"
import { mediaTypes } from "../domain/media"
import { Choice } from "../ui/Choice"
import { EmptyState } from "../ui/EmptyState"
import { WorkspacePicker } from "../ui/WorkspacePicker"
import { formatOf, MediaItem } from "./MediaItem"
import { OrganizeMedia } from "./OrganizeMedia"
import { useMediaUpload } from "./useMediaUpload"

const imports = [
  { name: "Google Drive", description: "Files and folders", Icon: HardDrive },
  { name: "Google Photos", description: "Photos and videos", Icon: Image },
  { name: "OneDrive", description: "Shared files", Icon: Cloud },
  { name: "Canva", description: "Finished designs", Icon: Palette },
  { name: "Figma", description: "Design frames", Icon: PenTool }
]

export function Media() {
  const { workspace } = useOrganization()

  return <MediaLibrary key={workspace.id} />
}

function MediaLibrary() {
  const { id, data, account, mediaId, workspace, go, openAsset, nameOf } = useOrganization()
  const media = data.media.filter((m) => !data.selected || m.workspaceId === data.selected)
  const folders = [...new Set(media.flatMap((m) => (m.folder ? [m.folder] : [])))]
  const selected = media.find((m) => m.id === mediaId)
  const [selectedFolder, openFolder] = useState(selected ? (selected.folder ?? "") : (folders[0] ?? ""))
  const folder = folders.includes(selectedFolder) ? selectedFolder : ""
  const [q, search] = useState(selected?.name ?? "")
  const [source, filter] = useState("All sources")
  const [sort, order] = useState("Newest first")
  const [format, setFormat] = useState("All file types")
  const [layout, view] = useState("Grid")
  const importing = id === "10.05"

  const { busy, choose, controls } = useMediaUpload({
    workspaceId: workspace.id,
    folder,
    onSaved(asset) {
      if (importing) {
        openAsset(asset.id)

        return
      }

      setFormat("All file types")
      filter("All sources")
      openFolder(asset.folder ?? "")
      search("")
    }
  })

  const destination = data.selected ? "Upload" : "Upload to " + workspace.name
  const uploadLabel = importing ? "Upload from device" : destination

  const matches = media.filter(
    (m) =>
      (!folder || folder === m.folder) &&
      (format === "All file types" || format === formatOf(m)) &&
      matchesMedia(m, q, nameOf(m.workspaceId)) &&
      (source === "All sources" ||
        (source === "Pinned" && m.pinned) ||
        (source === "Uploaded" && m.src.startsWith("/api/media")) ||
        (source === "Sample" && m.src.startsWith("/art")))
  )

  if (sort === "Name") {
    matches.sort((a, b) => a.name.localeCompare(b.name))
  }

  if (sort === "Pinned first") {
    matches.sort((a, b) => Number(b.pinned) - Number(a.pinned))
  }

  const uploadControl = (
    <Button
      title="Images and videos up to 25 MB. Large images resize automatically."
      variant={importing ? "link" : "default"}
      className={importing ? "h-auto p-0 text-[13px]" : "relative min-w-40 text-[13px]"}
      onClick={choose}
      disabled={busy}
    >
      {!importing && <Upload className={data.selected ? "absolute left-3" : ""} />}
      {uploadLabel}
    </Button>
  )

  if (importing) {
    return (
      <>
        <div className="flex flex-wrap justify-between gap-3 text-[13px] text-muted-foreground">
          <p>Add files to {workspace.name}’s media library.</p>
          {uploadControl}
        </div>
        {controls}
        <div className="grid gap-[29px] pt-2">
          {imports.map(({ name, description, Icon }) => (
            <div key={name} className="flex items-center gap-3 py-2">
              <span className="rounded-lg bg-secondary text-secondary-foreground p-3">
                <Icon size={16} />
              </span>
              <div className="grow grid gap-1">
                <h3>{name}</h3>
                <small>{description}</small>
              </div>
              <Button disabled variant="outline" className="w-[138px] text-[13px]">
                Not connected
              </Button>
            </div>
          ))}
        </div>
      </>
    )
  }

  return (
    <>
      <header className="flex flex-wrap items-center gap-3 pt-3 pb-[21px]">
        <h1 className="grow">Media</h1>
        {!data.selected && <WorkspacePicker all />}
        <Button variant="outline" className="relative w-[170px] text-[13px] shadow-none" onClick={() => go("10.05")}>
          <FolderInput className="absolute left-3" />
          Import files
        </Button>
        {uploadControl}
      </header>
      {controls}
      <div className="grid items-center grid-cols-2 lg:grid-cols-[1.6fr_1fr_1.1fr_0.76fr_124px] gap-4 [&_[data-slot=native-select-wrapper]]:w-full [&_select]:h-10 [&_select]:shadow-none">
        <div className="relative max-lg:col-span-2">
          <Input
            className="h-10 pr-9 shadow-none lg:mr-4 lg:w-[calc(100%-1rem)]"
            type="search"
            placeholder="Search media and tags"
            aria-label="Search media"
            value={q}
            onChange={(e) => {
              openFolder("")
              search(e.target.value)
            }}
          />
          <Search size={16} className="absolute top-3 right-3 lg:right-7 text-muted-foreground pointer-events-none" />
        </div>
        <Choice
          label="Media source"
          options={["All sources", "Uploaded", "Sample", "Pinned"]}
          value={source}
          onChange={(v) => {
            openFolder("")
            filter(v)
          }}
        />
        <Choice label="Sort media" options={["Newest first", "Pinned first", "Name"]} value={sort} onChange={order} />
        <Choice
          label="File type"
          options={["All file types", ...[...mediaTypes.values()].map((s) => s.toUpperCase())]}
          value={format}
          onChange={setFormat}
        />
        <Tabs value={layout} onValueChange={view}>
          <TabsList aria-label="Media layout" className="w-full">
            <TabsTrigger value="Grid">Grid</TabsTrigger>
            <TabsTrigger value="List">List</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      <div className="flex items-center flex-wrap gap-3 pt-[14px] pb-[13px] [&_button]:text-[13px] [&_button]:shadow-none max-lg:[&_button]:flex-1 max-lg:[&_button]:min-w-40">
        <Button
          variant={source === "Pinned" ? "secondary" : "outline"}
          className="relative w-[16.7%] min-w-32"
          aria-pressed={source === "Pinned"}
          onClick={() => {
            openFolder("")
            filter(source === "Pinned" ? "All sources" : "Pinned")
          }}
        >
          <Pin className="absolute left-3" />
          Pinned
        </Button>
        {folders.map((name) => (
          <Button
            key={name}
            variant={folder === name ? "secondary" : "outline"}
            className="relative w-[16.7%] min-w-32"
            aria-pressed={folder === name}
            title={folder === name ? "Show all files" : name}
            onClick={() => {
              openFolder(folder === name ? "" : name)
              search("")
              filter("All sources")
            }}
          >
            <Folder className="absolute left-3" />
            <span className="truncate px-5">{name}</span>
          </Button>
        ))}
      </div>
      <header className="flex justify-between items-center pt-3 pb-[7px] pr-14">
        <h2>{folder || (source === "All sources" ? "All files" : source)}</h2>
        <div className="flex items-center gap-3">
          {canSchedule(account.session) && matches.length > 0 && <OrganizeMedia files={matches} />}
          <small>
            {matches.length} {matches.length === 1 ? "file" : "files"}
          </small>
        </div>
      </header>
      <div
        key={layout}
        className={
          layout === "Grid"
            ? "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-x-4 gap-y-[19px] motion-safe:animate-reveal"
            : "grid divide-y motion-safe:animate-reveal"
        }
      >
        {matches.map((m) => (
          <MediaItem key={m.id} image={m} grid={layout === "Grid"} />
        ))}
      </div>
      {!media.length && (
        <EmptyState
          icon={Images}
          title="No media yet"
          description="Upload a photo or video to use in your posts."
          action="Choose a file"
          onClick={choose}
          disabled={busy}
        />
      )}
      {media.length > 0 && !matches.length && (
        <EmptyState
          icon={Images}
          title="No matching files"
          description="Search by workspace, file name or tag, or upload an image or video."
          action="Show all media"
          onClick={() => {
            search("")
            setFormat("All file types")
            openFolder("")
            filter("All sources")
          }}
        />
      )}
    </>
  )
}
