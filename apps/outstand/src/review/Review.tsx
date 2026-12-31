import { Button } from "@buildkitgg/shadcn/button"
import { Card, CardContent } from "@buildkitgg/shadcn/card"
import { useOrganization } from "../context"
import { Artwork } from "../ui/Artwork"
import { Face } from "../ui/Face"
import { Status } from "../ui/Status"
import { ActionBar } from "./ActionBar"
import { ApprovalQueue } from "./ApprovalQueue"
import { BatchReview } from "./BatchReview"
import { ReviewWorkspace } from "./ReviewWorkspace"
import { VersionHistory } from "./VersionHistory"

export function Review({ parent }: { parent?: string } = {}) {
  const { id, go, draft, posts, nameOf, data } = useOrganization()

  if (id === "07.01") {
    return <ApprovalQueue />
  }

  if (id === "07.04") {
    return <VersionHistory />
  }

  if (id === "07.10") {
    return <BatchReview clientPreview={parent === "07.08"} />
  }

  if (id === "07.11") {
    const decisions = posts.filter(
      (p) =>
        p.workspaceId === draft.workspaceId &&
        (["Approved", "Changes requested"].includes(p.status) || (p.id === draft.id && p.status === "Scheduled"))
    )

    return (
      <main className="min-h-screen bg-muted">
        <header className="flex items-center h-[108px] px-[42px] gap-4 [&>span]:size-[42px] [&_svg]:size-6">
          <Face name={nameOf(draft.workspaceId)} large />
          <h2>{nameOf(draft.workspaceId)}</h2>
        </header>
        <div data-motion="reveal" className="grid justify-center gap-14 pt-[54px] pb-6">
          <Card className="w-[min(592px,90vw)] min-h-[633px] py-[41px]">
            <CardContent className="px-10 grid gap-6 grow content-stretch grid-rows-[auto_auto_1fr]">
              <h1 className="text-[26px]">
                {draft.status === "Approved" && draft.clientReview?.length
                  ? "Internal review complete"
                  : "Review complete"}
              </h1>
              <p className="text-muted-foreground text-[15px]">
                Decisions for {nameOf(draft.workspaceId)} are saved in {data.name}.
              </p>
              <div className="pt-6 max-h-[382px] overflow-y-auto">
                {decisions.map((post) => (
                  <div key={post.id} className="h-[88px] flex items-center gap-3.5">
                    <span className="size-12 shrink-0">
                      <Artwork post={post} cover />
                    </span>
                    <div className="grow min-w-0 grid gap-1">
                      <b className="truncate text-[15px]">{post.title}</b>
                      <small>
                        {new Intl.ListFormat("en").format(post.channels)}, v{post.revision}
                      </small>
                    </div>
                    <span className="pr-4 [&_[data-slot=badge]]:rounded-md [&_[data-slot=badge]]:h-6">
                      <Status post={post} />
                    </span>
                  </div>
                ))}
              </div>
              {!decisions.length && <p>No decisions yet.</p>}
              {draft.status === "Approved" && <ActionBar post={draft} channel={draft.channels[0]} />}
              <Button className="w-full" onClick={() => go("02.01")}>
                Return to calendar
              </Button>
            </CardContent>
          </Card>
          <Button className="justify-self-center text-muted-foreground" variant="link" onClick={() => go("07.01")}>
            Back to approvals
          </Button>
        </div>
      </main>
    )
  }

  return <ReviewWorkspace />
}
