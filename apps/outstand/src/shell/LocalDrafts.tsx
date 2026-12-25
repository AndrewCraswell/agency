import { Button } from "@buildkitgg/shadcn/button"
import { FileText, Type, Image, Trash2 } from "lucide-react"
import { useEffect, useEffectEvent, useState } from "react"
import { useOrganization } from "../context"
import type { Post } from "../domain/model"

const date = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
const icons = { Article: FileText, Text: Type, Social: Image }

function hasContent(post: Post) {
  return post.title.trim() || post.body.trim() || post.asset || post.video || post.gallery?.length
}

export function LocalDrafts() {
  const { localDrafts, edit, nameOf, discardDraft, savingPost } = useOrganization()
  const [others, setOthers] = useState(localDrafts.list)
  const [confirm, setConfirm] = useState("")
  const refresh = useEffectEvent(() => setOthers(localDrafts.list()))

  useEffect(() => {
    const changed = () => refresh()
    window.addEventListener("storage", changed)

    return () => window.removeEventListener("storage", changed)
  }, [])

  const drafts = [
    ...localDrafts.current.map((post) => ({ key: post.id, post, modified: 0 })),
    ...others.map(({ key, entry, modified }) => ({ key, post: entry.post, modified }))
  ].filter(({ post }) => hasContent(post))

  if (!drafts.length) {
    return null
  }

  return (
    <section aria-label="Drafts on this device" className="grid min-w-0 gap-1">
      <h3 className="text-sm font-semibold">Continue on this device</h3>
      <div className="grid min-w-0 gap-1 max-h-40 overflow-auto">
        {drafts.map(({ key, post, modified }) => {
          const Icon = icons[post.format]
          const title = post.title.trim() || post.body.trim() || "Untitled post"
          const copy = modified && localDrafts.current.some((other) => other.id === post.id)
          const label = modified ? date.format(modified) : "This tab"

          return (
            <div key={key} className="flex items-center min-w-0 gap-1">
              {confirm === key ? (
                <>
                  <output className="text-sm grow truncate">Discard local edits to “{title}”?</output>
                  <Button variant="outline" onClick={() => setConfirm("")}>
                    Keep
                  </Button>
                  <Button
                    variant="destructive"
                    disabled={savingPost === post.id}
                    onClick={() => {
                      if (modified) {
                        localDrafts.discard(key)
                        setOthers(localDrafts.list())
                      } else {
                        discardDraft(post.id)
                      }

                      setConfirm("")
                    }}
                  >
                    Discard edits
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    variant="secondary"
                    className="justify-start flex-1 min-w-0 h-auto py-2"
                    onClick={() => {
                      if (modified) {
                        localDrafts.resume(key)
                        setOthers(localDrafts.list())
                      } else {
                        edit(post)
                      }
                    }}
                  >
                    <Icon />
                    <span className="grid min-w-0 grow text-left">
                      <span className="truncate">{title}</span>
                      <small className="truncate font-normal">
                        {nameOf(post.workspaceId)} / {label}
                      </small>
                    </span>
                    {copy ? "Resume as copy" : "Resume"}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={savingPost === post.id}
                    aria-label={"Discard edits to " + title + ", " + label}
                    onClick={() => setConfirm(key)}
                  >
                    <Trash2 />
                  </Button>
                </>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
