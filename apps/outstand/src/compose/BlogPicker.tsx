import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@buildkitgg/shadcn/popover"
import { Check, ChevronDown } from "lucide-react"
import { useState } from "react"
import { useOrganization } from "../context"
import type { Organization } from "../domain/model"
import { LookupStatus } from "./LookupStatus"
import { useComposeLookup } from "./useComposeLookup"

type BlogPickerProps = { accounts: Organization["accounts"] }

export function BlogPicker({ accounts }: BlogPickerProps) {
  const { data, draft, setDraft, id, go } = useOrganization()
  const [open, toggle] = useState(id === "05.04")
  const [name, write] = useState("")
  const site = draft.channels[0]
  const workspace = data.workspaces.find((w) => w.id === draft.workspaceId)
  const [accountId, selectAccount] = useState(accounts.find((a) => a.id === draft.variants.accountId)?.id)
  const account = accounts.find((a) => a.id === accountId) ?? accounts[0]
  const cms = site === "Webflow"
  const label = cms ? "CMS collection" : "Blog"
  const selected = draft.variants.blog || draft.variants.collection

  const result = useComposeLookup(
    open && account ? { kind: "blogs", accountId: account.id, workspaceId: draft.workspaceId } : undefined
  )

  const choices = data.posts
    .filter((p) => p.workspaceId === draft.workspaceId && p.format === "Article" && p.channels.includes(site))
    .map((p) => p.variants.blog || p.variants.collection)

  const drafts = [...new Set([selected, ...choices].filter(Boolean))]
  const blogs = result.value?.kind === "blogs" ? result.value.blogs : []
  const selectedId = account?.id === draft.variants.accountId ? draft.variants.blogId : undefined

  function choose(blog: string, blogId?: string) {
    const variants = { ...draft.variants }

    if (blogId !== variants.blogId || account?.id !== variants.accountId) {
      delete variants.authorId
      delete variants.link
    }

    delete variants.blog
    delete variants.collection
    delete variants.accountId
    delete variants.blogId
    variants[cms ? "collection" : "blog"] = blog

    if (account && blogId) {
      variants.accountId = account.id
      variants.blogId = blogId
    }

    setDraft({ ...draft, variants, accountIds: undefined })
    toggle(false)
    write("")
  }

  return (
    <div className="grid gap-2 text-[13px]">
      <b>{label}</b>
      <Popover open={open} onOpenChange={toggle}>
        <PopoverTrigger
          render={
            <Button
              aria-label={cms ? "Choose a collection" : "Choose a blog"}
              variant="outline"
              className="w-full justify-between h-10 shadow-none font-normal"
            />
          }
        >
          <span className="truncate">{selected || (cms ? "Choose a collection" : "Choose a blog")}</span>
          <ChevronDown />
        </PopoverTrigger>
        <PopoverContent
          sideOffset={-2}
          align="end"
          alignOffset={1}
          className="w-[396px] max-w-[calc(100vw-2rem)] p-3 gap-4 rounded-xl"
        >
          <PopoverTitle className="text-xs font-normal text-muted-foreground mt-1 pl-1">
            {data.preferences[site + "-site-" + draft.workspaceId] || workspace?.site || site}
          </PopoverTitle>

          {accounts.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {accounts.map((source) => (
                <Button
                  key={source.id}
                  aria-pressed={source.id === account?.id}
                  size="sm"
                  variant={source.id === account?.id ? "secondary" : "outline"}
                  onClick={() => selectAccount(source.id)}
                >
                  {source.name}
                </Button>
              ))}
            </div>
          )}
          <LookupStatus
            result={result}
            pending={"Loading " + (cms ? "collections" : "blogs") + " from " + site + "…"}
          />
          {result.value && !blogs.length && (
            <p className="px-2 text-muted-foreground text-[13px]">
              {cms ? "No collections found on this account." : "No blogs found on this account."}
            </p>
          )}
          <div className="flex flex-col gap-1 max-h-44 overflow-y-auto empty:hidden">
            {blogs.map((blog) => (
              <Button
                key={blog.id}
                variant={blog.id === selectedId ? "secondary" : "ghost"}
                className="justify-between h-14 shrink-0 text-[15px]"
                aria-pressed={blog.id === selectedId}
                onClick={() => choose(blog.title, blog.id)}
              >
                <span className="truncate">{blog.title}</span>
                {blog.id === selectedId && <Check />}
              </Button>
            ))}
            {!account &&
              drafts.map((blog) => (
                <Button
                  variant={blog === selected ? "secondary" : "ghost"}
                  key={blog}
                  className="justify-between h-14 shrink-0 text-[15px]"
                  onClick={() => choose(blog)}
                >
                  <span className="truncate">{blog}</span>
                  {blog === selected && <Check />}
                </Button>
              ))}
          </div>
          {!account && (
            <form
              className="mt-auto flex gap-2"
              onSubmit={(e) => {
                e.preventDefault()

                if (name.trim()) {
                  choose(name.trim())
                }
              }}
            >
              <Input
                aria-label={label + " name"}
                placeholder={label + " name"}
                maxLength={120}
                value={name}
                onChange={(e) => write(e.target.value)}
              />
              <Button type="submit" disabled={!name.trim()}>
                {cms ? "Use collection" : "Use blog"}
              </Button>
            </form>
          )}
          <Button
            className="justify-start border-t rounded-none text-[14px] h-12"
            variant="link"
            onClick={() => go("05.01")}
          >
            Manage blogs
          </Button>
        </PopoverContent>
      </Popover>
    </div>
  )
}
