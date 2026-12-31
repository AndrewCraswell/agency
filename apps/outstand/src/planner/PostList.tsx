import { Button } from "@buildkitgg/shadcn/button"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Table, TableBody, TableHead, TableHeader, TableCell, TableRow } from "@buildkitgg/shadcn/table"
import { MoreHorizontal } from "lucide-react"
import { useState } from "react"
import { plannerSelection } from "../application/postSelection"
import { canEditPost } from "../compose/usePostAccess"
import { useOrganization } from "../context"
import { approvalProgress } from "../domain/approval"
import type { Post } from "../domain/model"
import { groupPosts } from "../domain/posts"
import { Artwork } from "../ui/Artwork"
import { ResultPages } from "../ui/ResultPages"
import { Status } from "../ui/Status"
import { When } from "../ui/When"
import { BulkActions } from "./BulkActions"
import { Channels } from "./Channels"

const reviewLabels = new Map([
  ["Draft", "Not sent"],
  ["In review", "In review"],
  ["Changes requested", "Changes requested"],
  ["Approved", "Approved"]
])

function approvalLabel(post: Post) {
  if (post.status === "Approved" && post.clientReview?.length) {
    const progress = approvalProgress(post)
    const minimum = Math.min(...progress.map((item) => item.approved))

    return minimum + " of " + progress[0].required
  }

  if (post.approvals?.some((v) => v.revision === post.revision) && ["Scheduled", "Published"].includes(post.status)) {
    return "Approved"
  }

  return reviewLabels.get(post.status) ?? "—"
}

type PostListProps = { posts: Post[]; dense: boolean; query: string }

export function PostList({ posts, dense, query }: PostListProps) {
  const { edit, nameOf, account, data } = useOrganization()
  const [selected, setSelected] = useState<string[]>([])
  const titles = groupPosts(posts, (post) => post.title)

  const { eligible, visible, all, some } = plannerSelection(
    data,
    posts,
    selected,
    account.session?.access === "Contributor"
  )

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 -mx-1 min-h-0">
      <ResultPages key={query} items={posts} label="Post list pages">
        {(page) => (
          <div
            key={page[0]?.id}
            className={
              (page !== posts ? "[--pager:48px] " : "[--pager:0px] ") +
              (visible.length
                ? "[&>[data-slot=table-container]]:max-h-[max(245px,calc(100svh-358px-var(--pager)))]"
                : "[&>[data-slot=table-container]]:max-h-[max(245px,calc(100svh-260px-var(--pager)))]")
            }
          >
            <Table className="min-w-[880px] table-fixed [&_td]:text-[13px] [&_td:first-child]:pl-2.5">
              <TableHeader className="sticky top-0 z-10 bg-background [&_th]:h-[41px] [&_th]:pb-2 [&_th]:text-xs [&_th]:font-medium [&_th]:text-muted-foreground">
                <TableRow>
                  <TableHead className="w-[42px] pl-2.5">
                    <Checkbox
                      aria-label="Select all eligible drafts"
                      disabled={!eligible.length}
                      checked={all}
                      indeterminate={some}
                      onCheckedChange={(checked) => setSelected(checked ? eligible : [])}
                    />
                  </TableHead>
                  <TableHead className="w-[32.5%]">Post</TableHead>
                  <TableHead className="w-[12.1%]">Channels</TableHead>
                  <TableHead className="w-[13%]">Status</TableHead>
                  <TableHead className="w-[17%]">Approval</TableHead>
                  <TableHead>Publish date</TableHead>
                  <TableHead className="w-[56px]">
                    <span className="sr-only">Post details</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {page.map((p) => {
                  const checked = selected.includes(p.id)
                  const review = approvalLabel(p)

                  const context =
                    (titles.get(p.title)?.length ?? 0) > 1
                      ? " / " +
                        nameOf(p.workspaceId) +
                        " / " +
                        p.channels.join(", ") +
                        " / " +
                        (p.date || "Unscheduled")
                      : ""

                  const subtitle = data.selected && p.labels?.length ? p.labels.join(", ") : nameOf(p.workspaceId)

                  return (
                    <TableRow
                      className={
                        dense
                          ? "h-[70px] [&_td]:py-1.5 data-[state=selected]:bg-secondary/60"
                          : "h-[92px] data-[state=selected]:bg-secondary/60"
                      }
                      key={p.id}
                      data-state={checked ? "selected" : undefined}
                    >
                      <TableCell>
                        {(account.session?.access !== "Contributor" || p.status === "Draft") && (
                          <Checkbox
                            aria-label={"Select " + p.title + context}
                            checked={checked}
                            onCheckedChange={(v) =>
                              setSelected(
                                v
                                  ? [...visible.map((post) => post.id), p.id]
                                  : visible.filter((post) => post.id !== p.id).map((post) => post.id)
                              )
                            }
                          />
                        )}
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          className="h-auto max-w-full gap-4 text-left px-0 py-0 -ml-px align-middle"
                          onClick={() => edit(p, canEditPost(account.session, p.status) ? undefined : "02.09")}
                        >
                          <span
                            className={
                              (dense ? "h-[50px] w-[52px]" : "size-16") +
                              " shrink-0 [&>span]:bg-secondary [&>span]:text-primary [&>span]:ring-0"
                            }
                          >
                            <Artwork post={p} cover />
                          </span>
                          <span className="grid max-w-52 min-w-0 gap-1 -mt-1.5">
                            <b className="truncate text-[15px] font-semibold">{p.title}</b>
                            <small className="truncate text-xs font-medium" title={subtitle}>
                              {subtitle}
                            </small>
                          </span>
                        </Button>
                      </TableCell>
                      <TableCell className="max-w-44 whitespace-normal text-xs [&>span]:align-middle [&_img]:size-3.5">
                        <Channels names={p.channels} limit={4} />
                      </TableCell>
                      <TableCell
                        className={
                          "[&_[data-slot=badge]]:rounded-md [&_[data-slot=badge]]:h-[25px] [&_[data-slot=badge]>svg]:hidden " +
                          (p.status === "Draft"
                            ? "[&_[data-slot=badge]]:min-w-[53px]"
                            : "[&_[data-slot=badge]]:min-w-[80px]")
                        }
                      >
                        <Status post={p} />
                      </TableCell>
                      <TableCell>{review}</TableCell>
                      <TableCell className="[&_svg]:hidden">
                        <When post={p} />
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={"View details for " + p.title}
                          onClick={() => edit(p, "02.09")}
                        >
                          <MoreHorizontal />
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </ResultPages>
      {visible.length > 0 && <BulkActions posts={visible} onClear={() => setSelected([])} />}
    </div>
  )
}
