import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from "@buildkitgg/shadcn/dropdown-menu"
import { Table, TableBody, TableRow, TableHeader, TableCell, TableHead } from "@buildkitgg/shadcn/table"
import {
  ChartColumn,
  Check,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  History,
  Info,
  ListFilter,
  MessageSquare,
  Pause,
  Pencil,
  TriangleAlert
} from "lucide-react"
import { Fragment, useState } from "react"
import { ChannelMark } from "../compose/ChannelMark"
import { useOrganization } from "../context"
import { approvalProgress } from "../domain/approval"
import { scheduleInstant, workspaceZone } from "../domain/clock.ts"
import { zoneName } from "../domain/dates"
import { type Post } from "../domain/model"
import { createPost } from "../domain/posts"
import { matchesAccount } from "../domain/scheduling"
import { Artwork } from "../ui/Artwork"
import { EmptyState } from "../ui/EmptyState"
import { statusColor } from "../ui/Status"
import { HeldPosts } from "./HeldPosts"
import { RecoveryActions } from "./RecoveryActions"

function approval(post: Post, channel: string) {
  const revision = post.delivery?.[channel]?.revision ?? post.revision
  const status = post.delivery?.[channel]?.status ?? post.status

  if (status === "Changes requested" || status === "In review") {
    return status
  }

  if (revision === post.revision && post.clientReview?.includes(channel)) {
    const progress = approvalProgress(post).find((entry) => entry.channel === channel)

    if (progress && progress.approved < progress.required) {
      return progress.approved + " of " + progress.required + " approvals"
    }
  }

  const granted = post.approvals?.some(
    (a) =>
      a.revision === revision &&
      (!a.channels || a.channels.includes(channel)) &&
      (revision !== post.revision || a.round === post.reviewRound)
  )

  if (granted || status === "Approved") {
    return "Approved"
  }

  return "Not recorded"
}

function DestinationAction({ channel }: { channel: string }) {
  const { draft, edit } = useOrganization()
  const status = draft.delivery?.[channel]?.status ?? draft.status

  if (status === "Failed") {
    return <RecoveryActions channel={channel} />
  }

  if (status === "Changes requested") {
    return (
      <Button variant="secondary" onClick={() => edit(draft, "07.15")}>
        Review {channel}
      </Button>
    )
  }

  if (status === "Published") {
    return (
      <Button variant="outline" onClick={() => edit(draft, "09.17")}>
        <ExternalLink />
        <span className="grow">View post</span>
      </Button>
    )
  }

  return (
    <Button variant="outline" onClick={() => edit(draft, "02.09")}>
      View details
    </Button>
  )
}

export function Delivery() {
  const { draft: p, id, go, edit, nameOf, data } = useOrganization()

  const [filter, setFilter] = useState("All channels")

  if (id === "06.11") {
    return <HeldPosts />
  }

  if (!p.channels.length) {
    return (
      <EmptyState
        icon={Pencil}
        title="No destinations yet"
        description="Choose channels in the post editor to see their approval and publishing status."
        action="Edit post"
        onClick={() => edit(p)}
      />
    )
  }

  const partial = id === "06.04"
  const gallery = partial ? [p.asset] : [...new Set([p.asset, ...(p.gallery ?? [])])].slice(0, 4)
  const delivered = p.channels.filter((c) => (p.delivery?.[c]?.status ?? p.status) === "Published").length
  const failures = p.channels.filter((c) => p.delivery?.[c]?.status === "Failed")

  const ordered = partial
    ? p.channels.toSorted((a, b) => Number(failures.includes(b)) - Number(failures.includes(a)))
    : p.channels

  const statuses = [...new Set(ordered.map((c) => p.delivery?.[c]?.status ?? p.status))]
  const active = statuses.find((s) => s === filter)
  const history = ordered.filter((c) => !active || (p.delivery?.[c]?.status ?? p.status) === active)

  const timeZone = workspaceZone(data.preferences, p.workspaceId)
  const instant = scheduleInstant(p.date, timeZone)
  const scheduled = instant !== undefined && Number.isFinite(instant) ? new Date(instant) : undefined

  const unscheduled = p.date ? "Check the scheduled time" : "Unscheduled"

  const progress =
    delivered === p.channels.length
      ? "Simulation complete. Nothing went live."
      : "Simulated delivery is in progress. Nothing goes live."

  const summary = failures.length ? "Retry failed deliveries without repeating successful ones." : progress

  const time = scheduled
    ? scheduled.toLocaleString("en-US", {
        timeZone,
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit"
      })
    : unscheduled

  function detailFor(channel: string) {
    const delivery = p.delivery?.[channel]

    return delivery?.detail && delivery.detail !== delivery.status ? delivery.detail : time
  }

  function duplicate() {
    const post = createPost(p.format, p.workspaceId, p.title, p.body)
    edit({
      ...post,
      channels: p.channels,
      variants: p.variants,
      asset: p.asset,
      alt: p.alt,
      gallery: p.gallery,
      channelMedia: p.channelMedia,
      instagramCrops: p.instagramCrops,
      video: p.video
    })
  }

  return (
    <>
      <header className="flex flex-wrap items-start gap-3 pt-3 mb-[30px] max-sm:[&_button]:flex-1 [&_button]:text-[13px] [&_button]:mt-1">
        <div className="grow min-w-0 grid gap-2 max-sm:basis-full">
          <h1 className="wrap-anywhere">{p.title}</h1>
          <p className="text-muted-foreground">
            {time}
            {scheduled && " " + zoneName(scheduled, timeZone)}
          </p>
        </div>
        {partial ? (
          <>
            <Button variant="outline" className="w-[125px]" onClick={duplicate}>
              <Copy />
              <span className="grow">Duplicate</span>
            </Button>
            <Button className="w-[136px]" onClick={() => go("09.01")}>
              <ChartColumn />
              <span className="grow">See results</span>
            </Button>
          </>
        ) : (
          <>
            <Button variant="outline" className="w-[152px]" onClick={() => edit(p, "07.04")}>
              <History />
              <span className="grow">History</span>
            </Button>
            <Button className="w-[168px]" onClick={() => edit(p)}>
              <Pencil />
              <span className="grow">Edit post</span>
            </Button>
          </>
        )}
      </header>
      <div
        className={
          partial
            ? "grid grid-cols-1 min-[1200px]:grid-cols-[minmax(0,1.7fr)_minmax(17rem,1fr)] gap-7"
            : "grid grid-cols-1"
        }
      >
        <section className={partial ? "flex flex-col p-5 rounded-xl border min-h-[715px] min-w-0" : "min-w-0"}>
          <div
            className={
              partial
                ? "flex items-start gap-5 pb-[18px] border-b"
                : "flex items-start gap-4 sm:gap-9 mb-10 border p-[18px] rounded-xl [&_h2]:pt-1 max-sm:flex-wrap"
            }
          >
            <div className="flex gap-1.5 shrink-0 max-w-full overflow-x-auto">
              {gallery.map((asset) => (
                <div key={asset} className={partial ? "size-[72px]" : "w-[78px] h-[101px] shrink-0"}>
                  <Artwork post={{ ...p, asset, alt: asset === p.asset ? p.alt : "" }} cover />
                </div>
              ))}
            </div>
            <div className="grid gap-2 min-w-0 flex-1 max-sm:min-w-[65%]">
              <h2
                className={partial ? "pt-1 text-[21px]" : "uppercase tracking-wider text-[11px] text-muted-foreground"}
              >
                {partial
                  ? "Published to " +
                    delivered +
                    " of " +
                    p.channels.length +
                    (p.channels.length === 1 ? " channel" : " channels")
                  : "Shared caption"}
              </h2>
              <p className={partial ? "text-muted-foreground" : "text-[15px] leading-5 line-clamp-3 wrap-anywhere"}>
                {partial ? summary : p.body || "No shared caption"}
              </p>
            </div>
            {!partial && (
              <Button
                variant="ghost"
                aria-label="Compare versions"
                size="icon"
                className="ml-auto self-center"
                onClick={() => edit(p, "03.12")}
              >
                <ChevronRight />
              </Button>
            )}
          </div>
          {!partial && (
            <div className="space-y-2 mb-9">
              <h2 className="text-xl">Destinations</h2>
              <p className="text-muted-foreground">Each channel has its own version, approval and publishing status.</p>
            </div>
          )}
          <Table className="max-md:block max-md:[&_tbody]:block">
            <TableHeader
              className={
                partial
                  ? "max-md:sr-only [&_th]:h-[60px] [&_th]:px-1"
                  : "max-md:sr-only bg-muted [&_th]:h-11 [&_th]:px-3"
              }
            >
              <TableRow>
                {(partial
                  ? ["Destination", "Approval", "Publishing", "Action"]
                  : ["Channel", "Version", "Approval", "Publishing", "Timing", "Action"]
                ).map((label) => (
                  <TableHead className="text-[13px] text-muted-foreground px-2" key={label}>
                    {label === "Action" ? <span className="sr-only">Action</span> : label}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {ordered.map((channel) => {
                const item = p.delivery?.[channel]
                const status = item?.status ?? p.status
                const failed = status === "Failed"
                const recovery = partial && failed
                const height = recovery ? "md:h-[65px] border-b-0 [&_td]:pb-0" : "md:h-[113px]"
                const detail = detailFor(channel)
                const decision = approval(p, channel)

                const accountNames = data.accounts
                  .filter((a) => a.platform === channel && matchesAccount(p, a, data.accounts))
                  .map((a) => a.name)

                const StatusIcon = {
                  Failed: TriangleAlert,
                  Published: Check,
                  Approved: Check,
                  "On hold": Pause,
                  "Changes requested": MessageSquare,
                  "In review": MessageSquare,
                  Scheduled: Clock,
                  Draft: Clock
                }[status]

                return (
                  <Fragment key={channel}>
                    <TableRow
                      className={
                        "max-md:flex max-md:flex-wrap max-md:items-center max-md:py-3 max-md:gap-x-3 max-md:[&_td]:w-auto max-md:[&_td]:px-0 max-md:[&_td]:py-1 max-md:[&_td:empty]:hidden " +
                        (partial
                          ? height + " [&_td]:align-top md:[&_td]:pt-3.5 md:[&_td]:px-1"
                          : "md:h-[76px] md:[&_td]:px-3")
                      }
                    >
                      <TableCell className={partial ? "w-[36%]" : "w-[21%]"}>
                        <div className="flex items-center gap-3 [&_b]:text-[15px]">
                          <ChannelMark channel={channel} decorative />
                          <b>{channel}</b>
                        </div>
                        {partial && (
                          <small className="block mt-1 ml-8 whitespace-normal wrap-anywhere">
                            {accountNames.join(", ") || nameOf(p.workspaceId)}
                          </small>
                        )}
                      </TableCell>
                      {!partial && <TableCell className="w-[16%]">Version {item?.revision ?? p.revision}</TableCell>}
                      <TableCell className={partial ? "w-[20%]" : "w-[18%]"}>
                        <Badge
                          variant={decision === "Approved" ? "secondary" : "outline"}
                          className={
                            "rounded-md h-[25px] min-w-[125px] font-semibold " +
                            (decision === "Changes requested"
                              ? "bg-destructive/5 border-transparent text-destructive"
                              : "")
                          }
                        >
                          {decision === "Approved" && <Check />}
                          {decision === "Changes requested" && <MessageSquare />}
                          {decision}
                        </Badge>
                      </TableCell>
                      <TableCell colSpan={recovery ? 2 : 1}>
                        <Badge
                          className={
                            "rounded-md h-[25px] min-w-[110px] " +
                            (failed ? "bg-red-50 text-red-800" : statusColor[status])
                          }
                          variant="secondary"
                        >
                          <StatusIcon />
                          {status}
                        </Badge>
                        {partial && (
                          <small className={"block mt-2 whitespace-normal " + (failed ? "text-destructive" : "")}>
                            {detail}
                          </small>
                        )}
                      </TableCell>
                      {!partial && <TableCell className="whitespace-normal">{detail}</TableCell>}
                      {!recovery && (
                        <TableCell className="w-[164px] [&_button]:w-[144px] [&_button]:text-[13px] [&_fieldset>div]:flex-col [&_fieldset>div]:gap-1 py-2">
                          <DestinationAction channel={channel} />
                        </TableCell>
                      )}
                    </TableRow>
                    {recovery && (
                      <TableRow className="max-md:block">
                        <TableCell
                          colSpan={4}
                          className="max-md:block pb-3.5 pt-1 px-0 md:pl-8 [&_fieldset>div]:flex-wrap [&_button]:text-[13px] [&_button]:h-8 md:[&_button:first-child]:w-[202px] md:[&_button:nth-child(2)]:w-[157px]"
                        >
                          <DestinationAction channel={channel} />
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                )
              })}
            </TableBody>
          </Table>
          {partial ? (
            <footer className="border-t pt-6 mt-auto flex gap-6 items-center">
              <Button variant="outline" className="w-[174px] text-[13px]" onClick={() => edit(p, "06.10")}>
                <Eye />
                <span className="grow">View full post</span>
              </Button>
              <small>External delivery is off.</small>
            </footer>
          ) : (
            <p className="bg-secondary text-secondary-foreground text-[13px] rounded-lg mt-8 px-4 min-h-[46px] flex items-center gap-3">
              <Info size={16} />
              External delivery is off. Changes stay in your organization.
            </p>
          )}
        </section>
        {partial && (
          <aside aria-label="Delivery history" className="border rounded-xl p-[21px] min-w-0 wrap-anywhere">
            <div className="flex flex-wrap items-center gap-2 mb-5">
              <h2 className="text-[19px] font-bold mr-auto">History</h2>
              {statuses.length > 1 && (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label="Filter delivery history"
                        className="min-w-[100px] text-[13px]"
                      />
                    }
                  >
                    <ListFilter /> {active ?? "Filter"}
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuRadioGroup value={active ?? "All channels"} onValueChange={setFilter}>
                      {["All channels", ...statuses].map((option) => (
                        <DropdownMenuRadioItem key={option} value={option} closeOnClick>
                          {option}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              <Badge variant="secondary" className="w-20 h-6 rounded-md">
                Version {p.revision}
              </Badge>
            </div>
            {history.map((channel) => (
              <div key={channel} className="flex gap-3 min-h-[66px]">
                <span
                  className={
                    "rounded-full size-8 grid place-items-center " +
                    (failures.includes(channel) ? "bg-red-50 text-red-800" : "bg-secondary text-primary")
                  }
                >
                  <ChannelMark channel={channel} decorative />
                </span>
                <div className="grid content-start gap-1">
                  <b>
                    {channel} / {p.delivery?.[channel]?.status || p.status}
                  </b>
                  <small>{detailFor(channel)}</small>
                </div>
              </div>
            ))}
            <section className="bg-muted rounded-xl p-4 mt-7 grid gap-3">
              <h3 className="text-[11px] uppercase tracking-wider text-muted-foreground">
                {p.history.length ? "Version " + (p.revision - 1) + " to " + p.revision : "Caption"}
              </h3>
              {p.history[0] && <del className="line-clamp-2 text-destructive">{p.history[0].body}</del>}
              <p className="whitespace-pre-line line-clamp-3 text-primary">{p.body || "No shared caption"}</p>
            </section>
            <p className="text-muted-foreground text-xs mt-5">A new draft leaves live posts alone.</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Button variant="outline" className="grow text-[13px]" onClick={() => edit(p, "07.04")}>
                <History />
                All versions
              </Button>
              <Button variant="secondary" className="grow text-[13px]" onClick={duplicate}>
                <Copy />
                Copy to draft
              </Button>
            </div>
          </aside>
        )}
      </div>
    </>
  )
}
