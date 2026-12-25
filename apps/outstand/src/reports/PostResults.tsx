import { Button } from "@buildkitgg/shadcn/button"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Input } from "@buildkitgg/shadcn/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@buildkitgg/shadcn/table"
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpDown, ChevronRight, Search, X } from "lucide-react"
import { useState } from "react"
import { useOrganization } from "../context"
import { rankedPosts } from "../domain/reports"
import { formatName, percent, videoResults } from "../domain/reportSnapshot"
import { Artwork } from "../ui/Artwork"
import { Choice } from "../ui/Choice"
import { sourceReach, count, dayLabel, type Results, type Traffic } from "./performance"
import { TrafficTabs } from "./TrafficTabs"
import { VideoSelection } from "./VideoSelection"

type PostResultsProps = { rows: Results; period?: string }

const measures = ["Reach", "Engagements", "Rate", "Link clicks"] as const

type SortKey = (typeof measures)[number]

export function PostResults({ rows, period }: PostResultsProps) {
  const { id, posts, edit, data } = useOrganization()
  const [query, search] = useState("")
  const [label, setLabel] = useState("All labels")
  const [source, setSource] = useState<Traffic>("All")
  const [format, setFormat] = useState(id === "09.20" ? "Video" : "All formats")
  const [sort, order] = useState<{ key: SortKey; desc: boolean }>({ key: "Reach", desc: true })

  const [selected, pick] = useState<string[]>(() => {
    if (id !== "09.20") {
      return []
    }

    const videos = videoResults(posts, rows)
    const chosen = videos.filter((v) => data.preferences.comparedVideos?.split(",").includes(v.post.id))

    return (chosen.length === 2 ? chosen : videos.slice(0, 2)).map((v) => v.post.id)
  })

  const [page, show] = useState(0)
  const videos = format === "Video"
  const all = source === "All"
  const limit = videos ? 4 : 8

  const ranked = rankedPosts(posts, rows).map((row) => {
    const { post, engagements, clicks } = row

    const reach = all
      ? row.reach
      : sourceReach(
          rows.filter((r) => r.post === post.id),
          source
        )

    const folder = data.media.find((m) => m.id === post.asset)?.folder

    return {
      ...row,
      labels: [...(post.labels ?? []), ...(folder ? [folder] : [])],
      reach: reach ?? 0,
      sort: {
        Reach: reach ?? 0,
        Engagements: engagements,
        Rate: reach ? engagements / reach : 0,
        "Link clicks": clicks
      }
    }
  })

  const filtered = query !== "" || label !== "All labels" || source !== "All" || format !== "All formats"

  const visible = ranked
    .filter(
      (row) =>
        (format === "All formats" || formatName(row.post) === format) &&
        (label === "All labels" || row.labels.includes(label)) &&
        (all || row.reach > 0) &&
        [row.post.title, row.post.body].join(" ").toLowerCase().includes(query.trim().toLowerCase())
    )
    .sort((a, b) => (sort.desc ? -1 : 1) * (a.sort[sort.key] - b.sort[sort.key]))

  const checked = visible.filter(({ post }) => selected.includes(post.id))
  const begin = Math.min(page * limit, Math.floor(Math.max(0, visible.length - 1) / limit) * limit)
  const pageRows = visible.slice(begin, begin + limit)

  function onFilter() {
    show(0)
    pick([])
  }

  return (
    <div className="pt-[15px]">
      <div className="grid grid-cols-[1.08fr_1fr_1.34fr_1.42fr] gap-3 min-[1281px]:gap-[26px] items-center [&_select]:h-10 [&_[data-slot=native-select-wrapper]]:w-full">
        <Choice
          label="Post label"
          value={label}
          options={["All labels", ...new Set(ranked.flatMap((r) => r.labels))]}
          onChange={(v) => {
            setLabel(v)
            onFilter()
          }}
        />
        <Choice
          label="Post format"
          value={format}
          options={["All formats", ...new Set(["Video", ...ranked.map((r) => formatName(r.post))])]}
          onChange={(v) => {
            setFormat(v)
            onFilter()
          }}
        />
        <div className="relative">
          <Search className="absolute left-3 top-3 text-muted-foreground size-4 pointer-events-none" />
          <Input
            type="search"
            aria-label="Search posts"
            className="pl-10 h-10"
            value={query}
            onChange={(e) => {
              search(e.target.value)
              onFilter()
            }}
            placeholder="Search titles or captions"
          />
        </div>
        <TrafficTabs
          label="Post promotion"
          value={source}
          onChange={(v) => {
            setSource(v)
            order({ key: "Reach", desc: true })
            onFilter()
          }}
        />
      </div>
      {filtered && (
        <div className="flex justify-between items-center mt-7">
          <h2 className="text-xl">
            {visible.length} {videos ? "video" : "post"}
            {visible.length === 1 ? "" : "s"}
            {period ? " in " + period.split(" ")[0] : ""}
          </h2>
          <Button
            variant="outline"
            className="relative text-[13px] w-37 pl-7"
            onClick={() => {
              search("")
              setLabel("All labels")
              setSource("All")
              setFormat("All formats")
              onFilter()
            }}
          >
            <X className="absolute left-3" />
            Clear filters
          </Button>
        </div>
      )}
      <div
        className={
          (filtered ? "mt-[27px] " : "mt-[42px] ") + (videos ? "rounded-xl border overflow-hidden" : "border-b")
        }
      >
        <Table>
          <TableHeader className="bg-muted [&_th]:px-3 [&_th]:text-[13px] [&_th]:text-muted-foreground">
            <TableRow className={videos ? "h-[46px]" : "h-11"}>
              <TableHead className={videos ? "w-[32.5%]" : "w-[27%]"}>
                <span className={videos ? "pl-10" : undefined}>{videos ? "Video" : "Post"}</span>
              </TableHead>
              <TableHead className={videos ? "w-[14.6%]" : "w-[14%]"}>{videos ? "Published" : "Format"}</TableHead>
              {measures.map((key, i) => {
                const type = sort.desc ? ArrowDown : ArrowUp
                const Icon = sort.key !== key ? ArrowUpDown : type
                const direction = sort.desc ? "descending" : "ascending"

                return (
                  <TableHead
                    key={key}
                    className={["w-[12%]", "w-[16%]", "w-[12%]", ""][i]}
                    aria-sort={sort.key !== key ? "none" : direction}
                  >
                    <Button
                      className="px-0 text-[13px] group/sort"
                      variant="ghost"
                      disabled={!all && key !== "Reach"}
                      onClick={() => {
                        order({ key, desc: key !== sort.key || !sort.desc })
                        show(0)
                      }}
                    >
                      {!all && key === "Reach" ? source + " reach" : key}
                      <Icon
                        className={
                          sort.key === key
                            ? "size-3.5 text-primary"
                            : "size-3.5 opacity-0 group-hover/sort:opacity-100 group-focus-visible/sort:opacity-100 pointer-coarse:opacity-100"
                        }
                      />
                    </Button>
                  </TableHead>
                )
              })}
              <TableHead>
                <span className="sr-only">Details</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="[&_td]:px-3">
            {pageRows.map(({ post, reach, engagements, clicks }) => (
              <TableRow
                className={videos ? "h-[71px] data-[state=selected]:bg-secondary" : "h-[68px]"}
                key={post.id}
                data-state={selected.includes(post.id) ? "selected" : undefined}
              >
                <TableCell>
                  <div className="flex items-center gap-5">
                    {videos && all && (
                      <Checkbox
                        className="ml-1"
                        aria-label={"Compare " + post.title}
                        checked={selected.includes(post.id)}
                        disabled={selected.length === 2 && !selected.includes(post.id)}
                        onCheckedChange={(v) =>
                          pick(v ? [...selected, post.id] : selected.filter((x) => x !== post.id))
                        }
                      />
                    )}
                    <Button
                      className={
                        videos
                          ? "h-auto font-semibold text-left p-0 gap-[15px]"
                          : "h-auto font-semibold text-left p-0 gap-3"
                      }
                      variant="ghost"
                      onClick={() => edit(post, "09.04")}
                    >
                      <span className={videos ? "w-[46px] h-[43px] shrink-0" : "size-[42px] shrink-0"}>
                        <Artwork post={post} cover />
                      </span>
                      <span className="truncate max-w-56 max-[1281px]:max-w-36">{post.title}</span>
                    </Button>
                  </div>
                </TableCell>
                <TableCell>{videos ? dayLabel(post.date) : formatName(post)}</TableCell>
                <TableCell title={reach.toLocaleString()}>{videos ? reach.toLocaleString() : count(reach)}</TableCell>
                <TableCell>{all ? engagements.toLocaleString() : "—"}</TableCell>
                <TableCell>{all ? percent(engagements, reach).replace(".0%", "%") : "—"}</TableCell>
                <TableCell>{all ? clicks.toLocaleString() : "—"}</TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={"View results for " + post.title}
                    onClick={() => edit(post, "09.04")}
                  >
                    <ChevronRight />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {!visible.length && <p className="mt-6">No matching posts. Try a different filter or search term.</p>}
      {!all && (
        <p className="mt-4 text-muted-foreground">
          Only reach is available by source. Select All to see the other metrics.
        </p>
      )}
      {videos && all && !!visible.length && <VideoSelection checked={checked} />}
      {visible.length > limit && (
        <div className="mt-2 flex items-center gap-3">
          <span className="grow text-[13px] text-muted-foreground">
            Showing {begin + 1}–{begin + pageRows.length} of {visible.length} posts
          </span>
          {begin > 0 && (
            <Button size="sm" variant="outline" onClick={() => show(page - 1)}>
              <ArrowLeft />
              Previous page
            </Button>
          )}
          {begin + limit < visible.length && (
            <Button size="sm" variant="outline" onClick={() => show(page + 1)}>
              <ArrowRight />
              Next page
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
