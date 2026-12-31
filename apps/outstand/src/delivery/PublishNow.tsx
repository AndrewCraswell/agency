import { Button } from "@buildkitgg/shadcn/button"
import { useState } from "react"
import { publishNow } from "../adapters/publishNow"
import { directPublishing, publicationIssue } from "../application/immediate"
import { ChannelMark } from "../compose/ChannelMark"
import { Preview } from "../compose/Preview"
import { useOrganization } from "../context"
import { Face } from "../ui/Face"

export function PublishNow({ parent }: { parent: string }) {
  const { account, save, data, draft: p, go, nameOf, reload, now, savingPost, recovery } = useOrganization()
  const [busy, setBusy] = useState(false)
  const [active, choose] = useState(p.channels[0])
  const [failure, setFailure] = useState("")

  const issue =
    !import.meta.env.DEV || account.session?.access === "Contributor"
      ? "Immediate publishing is available to editors in the local simulator."
      : publicationIssue(data, p, now.getTime())

  async function confirm() {
    if (busy || issue) {
      return
    }

    setBusy(true)
    setFailure("")

    try {
      const post = directPublishing(data, p)
        ? await save(
            { ...p, status: "In review", clientReview: [], scheduleAfterApproval: false, reviewBy: undefined },
            ""
          )
        : p

      if (!post) {
        setFailure("Couldn’t save this version. Check your edits and try again.")

        return
      }

      await publishNow(account, post, data.accounts)

      if (!(await reload())) {
        setFailure("Queued for simulation. Refresh to check delivery.")

        return
      }

      go("06.04", { post: post.id }, true)
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Couldn’t start the simulation. Try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="flex items-center flex-wrap gap-2 mt-5 pr-6 mb-3 [&>span]:size-9">
        <Face name={nameOf(p.workspaceId)} large />
        <h2 className="grow text-[15px]">{nameOf(p.workspaceId)}</h2>
        {p.channels.map((c) => (
          <Button
            key={c}
            variant={active === c ? "secondary" : "ghost"}
            aria-label={"Preview " + c}
            aria-pressed={active === c}
            size="icon-sm"
            onClick={() => choose(c)}
          >
            <ChannelMark channel={c} />
          </Button>
        ))}
      </div>
      <div className="min-h-24 max-h-[48svh] overflow-auto p-px">
        {p.format === "Article" ? (
          <article className="rounded-xl border p-5 space-y-3 wrap-anywhere">
            <h2>{p.title}</h2>
            <p className="whitespace-pre-line">{p.body}</p>
          </article>
        ) : (
          <Preview key={active} channel={active} post={p} layout={p.format === "Text" ? "confirmation" : "client"} />
        )}
      </div>
      {issue || failure ? (
        <p role="alert" className="text-destructive">
          {issue || failure}
        </p>
      ) : (
        <p className="text-muted-foreground">
          Simulate publishing to {new Intl.ListFormat("en").format(p.channels)} now. Nothing goes live.
        </p>
      )}
      <div className="flex justify-end gap-3 mt-auto pt-4 border-t [&>button]:text-[13px]">
        <Button disabled={busy} className="w-[86px]" variant="outline" onClick={() => go(parent, { post: p.id })}>
          Cancel
        </Button>
        <Button
          disabled={!!issue || busy || !!savingPost || recovery?.conflict || recovery?.offline}
          className="w-40"
          onClick={confirm}
        >
          {busy ? "Publishing…" : "Publish now"}
        </Button>
      </div>
    </>
  )
}
