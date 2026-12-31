import { Button } from "@buildkitgg/shadcn/button"
import { Card, CardContent } from "@buildkitgg/shadcn/card"
import { Input } from "@buildkitgg/shadcn/input"
import { ArrowRight, ChevronDown } from "lucide-react"
import { useState } from "react"
import { useOrganization } from "../context"
import type { Post } from "../domain/model"
import { Artwork } from "../ui/Artwork"
import { ClientDecisionDetails } from "./ClientDecisionDetails"
import { ClientStatus } from "./ClientStatus"

type ClientDecisionsProps = {
  posts: Post[]
  pending: boolean
  guest: boolean
  onReturn: () => void
  onReview: (post: Post) => void
}

function lastActivity(post: Post) {
  return [post.comments?.at(-1)?.at ?? "", post.approvals?.at(-1)?.at ?? ""].sort()[1]
}

export function ClientDecisions({ posts, pending, guest, onReturn, onReview }: ClientDecisionsProps) {
  const { data } = useOrganization()
  const [search, setSearch] = useState("")
  const done = guest ? "Exit review" : "Return to calendar"
  const unavailable = guest && !posts.length
  const heading = unavailable ? "No versions available" : "You’re all caught up"

  const empty = unavailable
    ? "These posts are no longer shared. Ask the team for a link to the latest versions."
    : "Posts shared for approval will appear here."

  const searchable = posts.length > 4
  const term = searchable ? search.trim().toLowerCase() : ""

  const recent = posts
    .filter((post) => [post.title, ...post.channels].some((s) => s.toLowerCase().includes(term)))
    .toSorted((a, b) => lastActivity(b).localeCompare(lastActivity(a)))

  return (
    <section className="grid justify-center gap-12 py-14 max-sm:py-6 min-h-[calc(100svh-80px)] content-start bg-muted motion-safe:animate-reveal">
      <Card className="w-[min(592px,90vw)] py-10 max-sm:py-6">
        <CardContent className="grid gap-6 px-10 max-sm:px-4">
          <h1 aria-live="polite" className="text-[26px]">
            {pending ? "Review history" : heading}
          </h1>
          <p className="text-muted-foreground text-[15px]">
            {posts.length ? "Open a post to see decisions and comments on the latest version." : empty}
          </p>
          {searchable && (
            <Input
              type="search"
              aria-label="Search review history"
              placeholder="Search by title or channel"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          )}
          {posts.length > 0 && (
            <div className="min-w-0 max-h-[45svh] overflow-auto divide-y">
              {!recent.length && <output>No posts match your search.</output>}
              {recent.map((post) => (
                <details key={post.id} className="group">
                  <summary className="flex items-center gap-3 min-h-[88px] cursor-pointer rounded-lg hover:bg-muted focus-visible:outline-ring max-sm:flex-wrap max-sm:py-3 motion-safe:transition-colors">
                    <span className="size-12 shrink-0">
                      <Artwork post={post} cover />
                    </span>
                    <span className="grid min-w-0 grow gap-1 max-sm:basis-1/2">
                      <b className="text-[15px] truncate">{post.title}</b>
                      <small className="truncate">
                        {new Intl.ListFormat("en").format(post.channels)}, v{post.revision}
                      </small>
                    </span>
                    <ClientStatus post={post} />
                    <ChevronDown className="size-4 ml-auto shrink-0 text-muted-foreground group-open:rotate-180 motion-safe:transition-transform" />
                  </summary>
                  <ClientDecisionDetails post={post} />
                  {post.status === "Approved" && !!post.clientReview?.length && (
                    <Button className="my-3" onClick={() => onReview(post)}>
                      <ArrowRight />
                      Continue review
                    </Button>
                  )}
                </details>
              ))}
            </div>
          )}
          <Button className="w-full" onClick={onReturn}>
            {pending ? "Back to approvals" : done}
          </Button>
        </CardContent>
      </Card>
      <p className="text-center text-muted-foreground">Shared by {data.name}</p>
    </section>
  )
}
