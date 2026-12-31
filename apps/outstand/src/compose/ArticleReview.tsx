import { Button } from "@buildkitgg/shadcn/button"
import { Card, CardContent } from "@buildkitgg/shadcn/card"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { MessageSquare, Send } from "lucide-react"
import { useState } from "react"
import { ProviderIcon } from "../connections/BlogSites"
import { useOrganization } from "../context"
import { Artwork } from "../ui/Artwork"
import { ArticleBody, ArticleSection } from "./ArticleBody"
import { ArticleHeader } from "./ArticleHeader"
import { ArticlePublication } from "./ArticlePublication"
import { plannedTime } from "./plannedTime"
import { usePostAccess } from "./usePostAccess"

export function ArticleReview() {
  const { id, edit, draft: p, data, nameOf, save } = useOrganization()
  const { contributor } = usePostAccess()
  const [note, write] = useState("")
  const site = p.channels[0]

  const address =
    data.preferences[site + "-site-" + p.workspaceId] || data.workspaces.find((c) => c.id === p.workspaceId)?.site

  const planned = plannedTime(p, data.preferences)

  if (id !== "04.04") {
    return <ArticlePublication />
  }

  async function comment() {
    if (!note.trim() || contributor) {
      return
    }

    await save(
      {
        ...p,
        comments: [
          ...(p.comments ?? []),
          { author: data.displayName || data.name, text: note.trim(), at: new Date().toISOString(), private: true }
        ]
      },
      "04.04"
    )
    write("")
  }

  return (
    <>
      <ArticleHeader />
      <div className="grid min-[768px]:grid-cols-[minmax(0,1fr)_minmax(360px,33.2%)] min-h-[calc(100svh-80px)]">
        <article className="w-full min-w-0 max-w-[760px] mx-auto px-[34px] py-16">
          <ArticleSection post={p} />
          <h1 className="mt-[25px] mb-[15px] font-serif text-[40px] leading-[54px] font-medium tracking-[-0.023em] wrap-anywhere">
            {p.title}
          </h1>
          {p.asset && (
            <div className="my-6 overflow-hidden rounded-lg">
              <Artwork post={p} large />
            </div>
          )}
          <ArticleBody post={p} />
        </article>
        <aside data-motion="panel" className="bg-muted px-[31px] pr-9 py-12 min-w-0 wrap-anywhere">
          <h2 className="text-[23px] font-bold">Client sign-off</h2>
          <p className="mt-5 text-muted-foreground">Version {p.revision}</p>
          <div className="mt-[43px] grid gap-9">
            {(p.comments ?? []).map((c, i) =>
              i === 0 ? (
                <div key={c.at} className="flex gap-3.5">
                  <span className="size-[38px] grid place-items-center rounded-lg bg-secondary text-primary shrink-0">
                    <MessageSquare size={16} />
                  </span>
                  <div className="grid gap-1">
                    <b>
                      {c.author}
                      {c.private && <small className="ml-2">Team only</small>}
                    </b>
                    <p className="text-muted-foreground text-[13px] whitespace-pre-line wrap-anywhere">{c.text}</p>
                  </div>
                </div>
              ) : (
                <Card key={c.at + i} className="min-h-[154px] py-[18px]">
                  <CardContent className="px-[18px] grid gap-4 text-[15px]">
                    <b>
                      {c.author}
                      {c.private && <small className="ml-2">Team only</small>}
                    </b>
                    <p className="whitespace-pre-line wrap-anywhere leading-5">{c.text}</p>
                  </CardContent>
                </Card>
              )
            )}
            {!p.comments?.length && (
              <div className="flex items-start gap-3.5">
                <span className="size-[38px] grid place-items-center rounded-lg bg-secondary text-primary shrink-0">
                  <MessageSquare size={16} />
                </span>
                <div className="grid gap-1">
                  <b>No comments yet</b>
                  {!contributor && (
                    <p className="text-muted-foreground text-[13px]">Only your team can see private comments.</p>
                  )}
                </div>
              </div>
            )}
          </div>
          {!contributor && (
            <>
              <div className="relative mt-[70px]">
                <Textarea
                  aria-label="Add a private comment"
                  placeholder="Add a private comment"
                  value={note}
                  className="bg-card pr-12 shadow-none min-h-10 resize-none max-h-40"
                  onChange={(e) => write(e.target.value)}
                />
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="absolute right-1 top-1"
                  aria-label="Save private comment"
                  disabled={!note.trim()}
                  onClick={comment}
                >
                  <Send />
                </Button>
              </div>
              <Button
                variant="outline"
                className="w-full mt-9 text-[13px]"
                disabled={p.status !== "In review"}
                onClick={() => edit(p, "07.03")}
              >
                Request changes
              </Button>
            </>
          )}
          <Card className="mt-14 min-h-36 py-4">
            <CardContent className="grid gap-5 px-3.5">
              <div className="flex gap-3 items-center [&>span]:size-9">
                <ProviderIcon platform={site || "Blog"} />
                <div className="grid gap-1">
                  <b>{p.variants.blog || p.variants.collection || nameOf(p.workspaceId)}</b>
                  <small>
                    {site}
                    {address && " at " + address}
                  </small>
                </div>
              </div>
              <p className="border-t pt-5">{planned ? "Planned for " + planned : "No publish time yet"}</p>
            </CardContent>
          </Card>
        </aside>
      </div>
    </>
  )
}
