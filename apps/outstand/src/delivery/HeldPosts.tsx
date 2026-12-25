import { Button } from "@buildkitgg/shadcn/button"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Table, TableBody, TableCell, TableHeader, TableHead, TableRow } from "@buildkitgg/shadcn/table"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { CalendarCheck, CalendarClock, ChevronRight, ExternalLink, Play } from "lucide-react"
import { useState } from "react"
import { reviewHeld } from "../application/postTransitions"
import { useOrganization } from "../context"
import { workspaceZone } from "../domain/clock.ts"
import { validSchedule, reviewError } from "../domain/posts"
import { EmptyState } from "../ui/EmptyState"
import { When } from "../ui/When"

export function HeldPosts() {
  const { data, posts, workspace, go, edit, change, flush, account, now } = useOrganization()

  const held = posts
    .filter((p) => p.workspaceId === workspace.id && p.status === "On hold")
    .toSorted((a, b) => a.date.localeCompare(b.date))

  const missed = held.filter(
    (p) => !validSchedule(p.date, now.getTime(), workspaceZone(data.preferences, workspace.id))
  )

  const future = held.length - missed.length
  const title = missed.length === 1 ? "This post needs a new time" : "All posts need new times"

  const instructions = missed.length
    ? missed.length + (missed.length === 1 ? " post needs a new time." : " posts need new times.")
    : "Select the posts to send for review."

  const scheduled = future === 1 ? "1 post still has a future time" : future + " posts still have a future time"
  const [tab, choose] = useState("All")
  const [skipped, skip] = useState<string[]>([])

  const counts = new Map([
    ["All", held.length],
    ["Needs a time", missed.length],
    ["Future time", future]
  ])

  const channels = [...new Set(held.flatMap((p) => p.channels))]

  const selected = held.filter(
    (p) =>
      validSchedule(p.date, now.getTime(), workspaceZone(data.preferences, workspace.id)) &&
      !reviewError(p) &&
      !skipped.includes(p.id)
  )

  const locked = account.session?.access === "Contributor"

  async function review() {
    if (locked || !selected.length) {
      return
    }

    const moved = change(
      (w) => reviewHeld(w, workspace.id, selected, {}, new Date(), account.session),
      "Sent posts for internal review"
    )

    if (moved && (await flush())) {
      go("07.01")
    }
  }

  if (!held.length) {
    return (
      <EmptyState
        icon={CalendarCheck}
        title="No posts on hold"
        description={"There are no paused posts for " + workspace.name + "."}
        action="View planner"
        onClick={() => go("02.01")}
      />
    )
  }

  return (
    <>
      <header className="flex flex-wrap gap-4 items-center pt-3">
        <div className="grow">
          <h1>
            {held.length} {channels.length === 1 && channels[0]} {held.length === 1 ? "post" : "posts"} on hold
          </h1>
          <p className="text-muted-foreground mt-1">{workspace.name} / Choose which posts to review.</p>
        </div>
        <Button variant="outline" className="w-[220px] text-[13px]" onClick={() => go("11.01")}>
          <ExternalLink />
          <span className="grow">View accounts</span>
        </Button>
      </header>
      <div className="bg-secondary text-secondary-foreground px-4 py-3 flex flex-wrap gap-4 rounded-xl items-center mt-5 min-h-20">
        <span className="size-10 rounded-lg grid place-items-center bg-background text-primary">
          <CalendarCheck size={16} />
        </span>
        <div className="flex-1 min-w-48 grid gap-1.5">
          <h2>{future ? scheduled : title}</h2>
          <p>{future ? instructions : "Choose a future time before requesting review."}</p>
        </div>
        {!locked && future > 0 && (
          <Button className="w-[218px] h-10" disabled={!selected.length} onClick={review}>
            <Play />
            <span className="grow">
              Review {selected.length} {selected.length === 1 ? "post" : "posts"}
            </span>
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between my-4 gap-4">
        <Tabs value={tab} onValueChange={choose}>
          <TabsList aria-label="Held posts" className="w-[min(calc(100vw-2rem),605px)]">
            {[...counts].map(([value, n]) => (
              <TabsTrigger className="text-[13px]" key={value} value={value}>
                {value} {n}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <Button
          className="w-[224px] text-[13px]"
          variant="outline"
          disabled={locked || !missed.length}
          onClick={() => go("06.12")}
        >
          <CalendarClock />
          <span className="grow">Resolve missed times</span>
        </Button>
      </div>
      <Table>
        <TableHeader className="bg-muted [&_th]:h-9 [&_th]:text-xs">
          <TableRow>
            <TableHead className="w-[32%] pl-12">Post</TableHead>
            <TableHead className="w-[18%]">Channels</TableHead>
            <TableHead className="w-[16%]">Original time</TableHead>
            <TableHead className="w-[18%]">Publishing</TableHead>
            <TableHead>Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {held
            .filter(
              (p) =>
                tab === "All" ||
                validSchedule(p.date, now.getTime(), workspaceZone(data.preferences, workspace.id)) ===
                  (tab === "Future time")
            )
            .map((p) => {
              const futureTime = validSchedule(p.date, now.getTime(), workspaceZone(data.preferences, workspace.id))

              return (
                <TableRow key={p.id} className="[&_td]:py-1 [&_td]:h-[46px]">
                  <TableCell>
                    <div className="flex items-center gap-5">
                      <Checkbox
                        aria-label={"Review " + p.title}
                        checked={selected.some((q) => q.id === p.id)}
                        disabled={locked || !futureTime || !!reviewError(p)}
                        onCheckedChange={(value) =>
                          skip(value ? skipped.filter((id) => id !== p.id) : [...skipped, p.id])
                        }
                      />
                      <b>{p.title}</b>
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-normal text-[13px]">{p.channels.join(", ")}</TableCell>
                  <TableCell>
                    <When post={p} />
                  </TableCell>
                  <TableCell className={futureTime ? "" : "text-amber-800 dark:text-amber-200"}>
                    {futureTime ? "On hold" : "Needs a time"}
                  </TableCell>
                  <TableCell>
                    <Button variant="link" className="w-full justify-between px-0" onClick={() => edit(p, "02.12")}>
                      Review time
                      <ChevronRight />
                    </Button>
                  </TableCell>
                </TableRow>
              )
            })}
        </TableBody>
      </Table>
      {!counts.get(tab) && (
        <EmptyState
          icon={CalendarCheck}
          title="No posts match this filter"
          description="Choose another tab to see other posts on hold."
          action="Show all posts"
          onClick={() => choose("All")}
        />
      )}
    </>
  )
}
