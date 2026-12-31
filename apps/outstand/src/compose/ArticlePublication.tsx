import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { toast } from "@buildkitgg/shadcn/toast"
import { CalendarDays, CheckCircle2, Check, Clock, Copy, ExternalLink, Eye, Globe, Pencil, Plus } from "lucide-react"
import { useOrganization } from "../context"
import { articleExcerpt } from "../domain/article"
import { Artwork } from "../ui/Artwork"
import { plannedTime } from "./plannedTime"

export function ArticlePublication() {
  const { draft: p, edit, nameOf, data } = useOrganization()
  const published = p.status === "Published"
  const link = /^https:\/\//i.test(p.variants.link) && URL.canParse(p.variants.link) ? p.variants.link : ""
  const site = p.channels[0] || "Blog"

  const address =
    data.preferences[site + "-site-" + p.workspaceId] || data.workspaces.find((c) => c.id === p.workspaceId)?.site

  const journal = p.variants.blog || p.variants.collection || nameOf(p.workspaceId)
  const Icon = published ? CheckCircle2 : CalendarDays

  const time = plannedTime(p, data.preferences, true)

  const items = [
    { action: p.status + " in Outstand", detail: time || "No publish time yet" },
    ...(p.approvals ?? []).map((a) => ({ action: a.name + " approved version " + a.revision, detail: a.role })),
    { action: "Version " + p.revision, detail: p.variants.author ? "By " + p.variants.author : "Article details" }
  ]

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      toast.add({ title: "Copied article link" })
    } catch {
      toast.add({ title: "Select the link and copy it manually." })
    }
  }

  return (
    <>
      <header className="flex items-center pt-3 mb-[39px]">
        <div className="grow min-w-0 wrap-anywhere">
          <h1 className="text-[29px] leading-9">{p.title}</h1>
          <p className="mt-2 text-muted-foreground">
            {journal} on {site}
          </p>
        </div>
        <Button
          className="w-[168px] text-[13px] mr-1"
          variant="outline"
          onClick={() => edit(p, published ? "04.03" : "04.04")}
        >
          {published ? <Pencil /> : <Eye />}
          <span className="grow">{published ? "Edit article" : "Preview"}</span>
        </Button>
      </header>
      <section className="flex gap-6 rounded-xl border min-h-[146px] p-7 mb-[33px]">
        <span className="grid place-items-center rounded-lg bg-secondary text-primary size-[53px] shrink-0 mt-1">
          <Icon size={16} />
        </span>
        <div className="grid gap-3 content-start">
          <h2 className="text-[22px] leading-8">{published ? "Published on " + site : p.status + " in Outstand"}</h2>
          <p className="text-[15px] text-muted-foreground">
            {time || "No publish time yet"}
            {!published && ". Delivery is simulated."}
          </p>
        </div>
      </section>
      <div className="grid min-[1024px]:grid-cols-[minmax(0,1.61fr)_minmax(340px,1fr)] gap-[30px] wrap-anywhere">
        <article className="border rounded-xl min-h-[488px] flex flex-col pt-[30px] px-[25px] pb-14">
          <small className="uppercase text-[11px] text-amber-950 dark:text-amber-200 font-semibold tracking-[0.09em]">
            Article preview
          </small>
          <h2 className="text-[33px] font-serif mt-10 leading-[44px] font-medium tracking-[-0.02em]">{p.title}</h2>
          {p.asset && <Artwork post={p} large />}
          <p className="mt-6 text-muted-foreground text-[17px] leading-[23px] max-w-[610px] whitespace-pre-wrap">
            {articleExcerpt(p)}
          </p>
          <footer className="mt-auto pt-[34px] border-t grid gap-9">
            <div className="flex items-center gap-3">
              <span className="bg-secondary text-primary grid place-items-center size-[38px] rounded-lg">
                <Globe size={16} />
              </span>
              <div className="grid gap-1">
                <b>{journal}</b>
                <small>{address}</small>
              </div>
            </div>
            <div className="flex items-center justify-between pr-[18%]">
              {p.variants.author && <b>By {p.variants.author}</b>}
              <Badge variant="secondary" className="w-20 rounded-md h-6 ml-auto">
                Version {p.revision}
              </Badge>
            </div>
          </footer>
        </article>
        <aside data-motion="panel" className="border rounded-xl p-6 flex flex-col">
          {published ? (
            <>
              <h2 className="text-xl">Article link</h2>
              {link ? (
                <>
                  <div className="border rounded-lg px-3 h-10 mt-[30px] flex items-center gap-1">
                    <span className="truncate grow select-all">{link}</span>
                    <Button aria-label="Copy article link" size="icon-xs" variant="ghost" onClick={copy}>
                      <Copy />
                    </Button>
                  </div>
                  <Button
                    className="w-full mt-[35px] text-[13px]"
                    variant="outline"
                    onClick={() => window.open(link, "_blank", "noopener,noreferrer")}
                  >
                    <ExternalLink />
                    <span className="grow">Open article</span>
                  </Button>
                </>
              ) : (
                <div className="flex gap-3 items-start mt-7 rounded-lg bg-muted px-4 py-5">
                  <Globe size={18} className="shrink-0 mt-0.5 text-muted-foreground" />
                  <div className="grid gap-1.5">
                    <h3>No article link yet</h3>
                    <p className="text-muted-foreground text-[13px] leading-5">
                      {site} hasn’t provided a public URL. You can still prepare a social draft.
                    </p>
                  </div>
                </div>
              )}
              <div className="border-t mt-11 pt-9">
                <h2>Share on social</h2>
                <p className="mt-5 text-muted-foreground">
                  Create a LinkedIn draft from this article. Review the caption before you share it.
                </p>
                <Button className="w-full mt-[49px] text-[13px]" onClick={() => edit(p, "04.08")}>
                  <Plus />
                  <span className="grow">Create social draft</span>
                </Button>
              </div>
            </>
          ) : (
            <>
              <h2 className="text-xl">Publishing history</h2>
              <ol className="mt-12">
                {items.map(({ action, detail }, i) => (
                  <li key={action + i} className="flex gap-4 min-h-[78px]">
                    <span className="relative size-5 rounded-full bg-muted text-primary grid place-items-center">
                      {i === 0 ? <Clock size={13} /> : <Check size={13} />}
                      {i < items.length - 1 && <span className="absolute w-px bg-border h-[58px] top-5" />}
                    </span>
                    <span className="grid gap-1 content-start">
                      <b>{action}</b>
                      <small className="text-[13px]">{detail}</small>
                    </span>
                  </li>
                ))}
              </ol>
              <Button className="self-start text-[13px]" variant="link" onClick={() => edit(p, "07.04")}>
                See history
              </Button>
              <Button variant="outline" className="mt-auto mb-[29px] text-[13px]" onClick={() => edit(p, "04.05")}>
                <CalendarDays />
                <span className="grow">Change publish time</span>
              </Button>
            </>
          )}
        </aside>
      </div>
    </>
  )
}
