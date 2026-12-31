import {
  CommandDialog,
  Command,
  CommandInput,
  CommandList,
  CommandGroup,
  CommandEmpty
} from "@buildkitgg/shadcn/command"
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  MessageSquare,
  Images,
  Plug,
  LayoutGrid,
  Plus,
  Settings,
  Tag,
  Building2,
  UserRound
} from "lucide-react"
import { useRef, useState } from "react"
import { useOrganization } from "../context"
import { createPost } from "../domain/posts"
import { catalog, canonical } from "../layout"
import { canOpen } from "../organization/access"
import { useDirectory } from "../organization/useDirectory"
import type { SurfaceVisibility } from "../ui/useSurface"
import { matchingEntries, recentEntries, matchesWords, searchEntries, type SearchEntry } from "./search"
import { SearchResult, type Result } from "./SearchResult"

const icons = {
  post: CalendarDays,
  media: Images,
  label: Tag,
  conversation: MessageSquare,
  workspace: Building2,
  account: Plug,
  person: UserRound
}

type SearchPaletteProps = { close: () => void; visibility: SurfaceVisibility }

const pageSize = 24

export function SearchPalette({ close, visibility }: SearchPaletteProps) {
  const { data, id, account, workspace } = useOrganization()
  const directory = useDirectory(canOpen("13.07", account.session) && canOpen(canonical("13.07"), account.session))
  const active = data.selected || (id === "01.03" || id === "08.05" ? workspace?.id : "")
  const records = searchEntries({ ...data, selected: active }, account.session, directory.data)

  return (
    <SearchDialog
      close={close}
      visibility={visibility}
      records={records}
      directoryError={directory.error}
      heading={active ? workspace?.name : "All workspaces"}
    />
  )
}

type SearchDialogProps = SearchPaletteProps & {
  records: ReturnType<typeof searchEntries>
  directoryError: ReturnType<typeof useDirectory>["error"]
  heading?: string
}

function SearchDialog({ close, visibility, records, heading, directoryError }: SearchDialogProps) {
  const {
    id,
    data,
    account,
    workspace,
    select,
    go,
    openAsset,
    edit,
    open,
    reveal,
    recentSearches,
    rememberSearch,
    now
  } = useOrganization()

  const initialSearch = id === "01.06" ? (data.preferences.savedSearch ?? "") : ""
  const [search, updateSearch] = useState(initialSearch)
  const [wasOpen, setWasOpen] = useState(visibility.open)
  const [offset, setOffset] = useState(0)
  const [selection, selectResult] = useState("")
  const input = useRef<HTMLInputElement>(null)

  function setSearch(query: string) {
    updateSearch(query)
    setOffset(0)
  }

  // A second shortcut can reopen the palette before the previous exit finishes.
  // Keep the outgoing results visible, then start the new search from scratch.
  if (wasOpen !== visibility.open) {
    setWasOpen(visibility.open)

    if (visibility.open) {
      setSearch(initialSearch)
      selectResult("")
    }
  }

  const term = search.trim()
  const tag = /^label:/i.test(term)
  const allowed = (page: string) => canOpen(page, account.session) && canOpen(canonical(page), account.session)
  const matches = term ? matchingEntries(records, term) : recentEntries(records, recentSearches, data, now)
  const start = offset < matches.length ? offset : 0
  const results = matches.slice(start, start + pageSize)
  const end = start + results.length
  const section = term ? heading : "Recent and shortcuts"

  function showPage(index: number) {
    setOffset(index)
    selectResult(matches[index].id)
    input.current?.focus()
  }

  function choose(entry: SearchEntry) {
    if (entry.type === "label") {
      setSearch("label:" + entry.label)

      return
    }

    rememberSearch(entry.id)

    if (entry.type === "person") {
      reveal(entry.page, entry.record)

      return
    }

    const target = entry.type === "post" ? entry.post.workspaceId : entry.workspaceId

    if (target !== data.selected) {
      select(target)
    }

    switch (entry.type) {
      case "post":
        edit(entry.post)
        break
      case "media":
        openAsset(entry.record)
        break
      case "account":
        reveal(entry.page, entry.record)
        break
      case "workspace":
        go("01.03")
        break
      case "conversation":
        go("08.01", { conversation: entry.record })
        break
    }
  }

  const result = (entry: SearchEntry) => (
    <SearchResult key={entry.id} item={{ ...entry, icon: icons[entry.type], run: () => choose(entry) }} />
  )

  const commands: Result[] = []

  if (!term) {
    for (const c of records) {
      if (c.type === "workspace" && !results.some((result) => result.id === c.id)) {
        commands.push({ ...c, icon: Building2, run: () => choose(c) })
      }
    }
  }

  if (allowed("13.01")) {
    commands.push({
      id: "account",
      title: "Account",
      subtitle: "Profile and sign-in settings",
      icon: Settings,
      run: () => go("13.01")
    })
  }

  for (const c of catalog) {
    if (
      c.id === "01.06" ||
      !allowed(c.id) ||
      (!term && !["01.01", "02.01", "07.01", "08.01", "09.01", "09.07", "10.04", "11.01"].includes(c.id))
    ) {
      continue
    }

    commands.push({
      id: c.id,
      title: c.title,
      subtitle: c.group + " / " + c.id,
      icon: LayoutGrid,
      run: () => {
        go(c.id, null)
      }
    })
  }

  const title = term.slice(0, 150)

  const create: Result = {
    id: "create-post",
    title: "Create a post",
    subtitle: title ? "Use “" + title + "” as the title" : "Choose a format",
    icon: Plus,
    run: () => (title ? edit(createPost("Social", workspace.id, title)) : open("format"))
  }

  const pages = commands.filter((item) => matchesWords(item.title + " " + item.subtitle, term))
  const firstPage = term && !results.length ? pages.shift() : undefined

  return (
    <CommandDialog
      className="sm:max-w-[676px] max-h-[min(512px,80svh)] top-[max(10svh,calc(50svh-256px))] translate-y-0"
      {...visibility}
      showCloseButton
      title="Search Outstand"
      description="Search posts, workspaces, media, conversations, accounts, people and pages."
      onOpenChange={(value) => {
        if (!value) {
          close()
        }
      }}
    >
      <Command
        inert={!visibility.open}
        label="Search pages and work"
        className="h-auto p-0"
        shouldFilter={false}
        value={selection}
        onValueChange={selectResult}
      >
        <div className="h-[75px] shrink-0 flex items-center border-b pl-3 pr-14 [&>div]:w-full [&_[data-slot=input-group]]:bg-transparent [&_[data-slot=input-group]]:border-transparent [&_[data-slot=input-group]]:ring-0 [&_[data-slot=input-group]]:gap-4 [&_svg]:size-[18px] [&_svg]:opacity-100">
          <CommandInput
            ref={input}
            className="text-base font-semibold"
            placeholder="Search posts, workspaces, people and accounts"
            aria-label="Search pages and work"
            value={search}
            onValueChange={setSearch}
          />
        </div>
        <CommandList key={start} className="max-h-[min(437px,calc(80svh-75px))] px-2 py-4">
          <CommandEmpty>No matching results.</CommandEmpty>
          <CommandGroup
            heading={matches.length > pageSize ? `${heading} (${start + 1}–${end} of ${matches.length})` : section}
            className="[&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:pl-[17px] [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-widest [&_[cmdk-group-heading]]:mb-2"
          >
            {results.slice(0, 4).map(result)}
            {firstPage && <SearchResult item={firstPage} />}
            {!start && workspace && !tag && allowed("03.01") && <SearchResult item={create} />}
          </CommandGroup>
          {results.length > 4 && (
            <CommandGroup heading="More results" className="mt-6">
              {results.slice(4).map(result)}
              {end < matches.length && (
                <SearchResult
                  item={{
                    id: "next-results",
                    icon: ArrowRight,
                    title: "Next results",
                    subtitle: `Show ${end + 1}–${Math.min(end + pageSize, matches.length)}`,
                    run: () => showPage(end)
                  }}
                />
              )}
            </CommandGroup>
          )}
          {start > 0 && (
            <SearchResult
              item={{
                id: "previous-results",
                icon: ArrowLeft,
                title: "Previous results",
                subtitle: `Show ${start - pageSize + 1}–${start}`,
                run: () => showPage(start - pageSize)
              }}
            />
          )}
          {pages.length > 0 && (
            <CommandGroup heading={term ? "Pages" : "Workspaces and pages"} className="mt-6">
              {pages.map((item) => (
                <SearchResult item={item} key={item.id} />
              ))}
            </CommandGroup>
          )}
          {directoryError && <output className="px-4 py-2 text-muted-foreground">{directoryError}</output>}
        </CommandList>
      </Command>
    </CommandDialog>
  )
}
