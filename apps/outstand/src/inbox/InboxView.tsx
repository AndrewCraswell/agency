import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { toast } from "@buildkitgg/shadcn/toast"
import { Search, Inbox, SearchX } from "lucide-react"
import { useState } from "react"
import { moveConversation } from "../application/conversations"
import { useOrganization } from "../context"
import { plusDays, monday } from "../domain/posts"
import { WorkspaceHome } from "../today/WorkspaceHome"
import { EmptyState } from "../ui/EmptyState"
import { ResultPages } from "../ui/ResultPages"
import { Conversation } from "./Conversation"
import { ConversationFilters } from "./ConversationFilters"
import { ConversationRow } from "./ConversationRow"
import { FilterChoice } from "./FilterChoice"
import { all, matchesConversation, sentiments, kinds, type Chat } from "./filters"
import { NotificationHistory } from "./NotificationHistory"

const states = ["Open", "Later", "Done"] as const

export function InboxView() {
  const { id, requested: page, conversationId, queries, change, nameOf, now, go, data, select } = useOrganization()
  const [filter, setFilter] = useState(all)
  const channels = [all.channel, ...new Set(queries.conversations.map((c) => c.channel))]
  const [q, search] = useState("")

  const requested = queries.conversations.find((c) => c.id === conversationId)

  const initial =
    requested ??
    (id === "08.01" ? queries.conversations.find((c) => c.id === data.preferences.selectedConversation) : undefined)

  const [state, setState] = useState<string>(initial?.state ?? "Open")
  const [reading, setReading] = useState(!!initial || id === "08.02" || id === "08.03")

  const [selected, set] = useState(
    initial?.id ?? (id === "08.02" ? queries.inbox("Open").find((c) => c.kind === "Direct message")?.id : undefined)
  )

  const request = requested && requested.id + "-" + (requested.followUps?.length ?? 0)
  const query = q.trim().toLowerCase()
  const matches = (chat: Chat) => matchesConversation(chat, filter, query, nameOf(chat.workspaceId))
  const [previousRequest, setPreviousRequest] = useState(request)

  if (previousRequest !== request) {
    setPreviousRequest(request)

    if (requested) {
      if (!matches(requested)) {
        reset()
      }

      setState(requested.state)
      set(requested.id)
      setReading(true)
    }
  }

  const filters =
    !!q ||
    filter.sender !== all.sender ||
    filter.kind !== all.kind ||
    filter.channel !== all.channel ||
    filter.sentiment !== all.sentiment

  const chats = queries.inbox(state).filter(matches)
  const otherTab = queries.conversations.length ? "View " + queries.conversations[0].state : "View accounts"
  const current = chats.find((c) => c.id === selected) ?? chats[0]

  function reset() {
    search("")
    setFilter(all)
  }

  if (id === "08.05") {
    return <WorkspaceHome days={Array.from({ length: 7 }, (_, i) => plusDays(monday(now), i))} />
  }

  if (id === "08.06") {
    return <NotificationHistory />
  }

  function choose(chat: Chat) {
    if (!matches(chat)) {
      reset()
    }

    setState(chat.state)
    set(chat.id)
    setReading(true)
    go(page, { conversation: chat.id })
  }

  function clearSelection() {
    if (conversationId) {
      go(page, null, true)
    }

    set(undefined)
    setReading(false)
  }

  function move(chat: Chat, to: Chat["state"]) {
    function update(from: Chat["state"], next: Chat["state"]) {
      return change((w) => moveConversation(w, chat.id, from, next))
    }

    if (!update(chat.state, to)) {
      return
    }

    const index = chats.indexOf(chat)
    const next = chats[index + 1] ?? chats[index - 1]
    set(next?.id)
    go(page, next ? { conversation: next.id } : null, true)
    setReading(false)

    const notice = toast.add({
      title: "Moved " + chat.name + " to " + to,
      actionProps: {
        children: "Undo",
        onClick: () => {
          if (update(to, chat.state)) {
            choose(chat)
          }

          toast.close(notice)
        }
      }
    })
  }

  return (
    <div className="grid -mx-3 -my-3 min-[1281px]:-mx-9 min-[1281px]:-my-4 h-[calc(100svh-59px)] min-[1281px]:h-[calc(100svh-66px)] min-h-[36rem] grid-cols-1 min-[1024px]:grid-cols-[332px_minmax(0,1fr)] min-[1152px]:grid-cols-[332px_minmax(0,1fr)_minmax(16rem,24.2%)] min-[1281px]:grid-cols-[minmax(21rem,29%)_minmax(0,1fr)_minmax(16rem,26%)] lg:divide-x overflow-hidden bg-card">
      <section
        aria-label="Conversations"
        className={"flex flex-col min-h-0 min-w-0 " + (reading && current ? "max-lg:hidden" : "")}
      >
        <div className="grid gap-[11px] px-4 pt-[13px] pb-[18px]">
          <div className="flex items-center gap-2 mb-[3px]">
            <h1 className="grow text-[23px] leading-[34px] font-bold">Inbox</h1>
            {filters && chats.length > 0 && (
              <Button variant="ghost" size="sm" onClick={reset}>
                Clear filters
              </Button>
            )}
            <ConversationFilters
              filter={filter}
              channels={channels}
              count={(draft) =>
                queries.inbox(state).filter((c) => matchesConversation(c, draft, query, nameOf(c.workspaceId))).length
              }
              onApply={(value) => {
                clearSelection()
                setFilter(value)
              }}
            />
          </div>
          <Tabs
            value={state}
            onValueChange={(value) => {
              clearSelection()
              setState(value)
            }}
          >
            <TabsList className="w-full bg-muted [&_button]:text-[13px]" aria-label="Conversation status">
              {states.map((s) => (
                <TabsTrigger key={s} value={s}>
                  {s} {s !== "Done" && queries.inbox(s).filter(matches).length}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <div className="relative">
            <Input
              className="h-[37px] pr-10 shadow-none"
              type="search"
              aria-label="Search conversations"
              placeholder="Search conversations"
              value={q}
              onChange={(e) => {
                clearSelection()
                search(e.target.value)
              }}
            />
            {!q && (
              <Search
                aria-hidden
                className="absolute pointer-events-none top-2.5 right-3 text-muted-foreground"
                size={16}
              />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <FilterChoice
              label="Account"
              value={filter.channel}
              onChange={(channel) => setFilter({ ...filter, channel })}
              options={channels}
            />
            <FilterChoice
              label="Type"
              value={filter.kind}
              onChange={(kind) => setFilter({ ...filter, kind })}
              options={kinds}
            />
            <FilterChoice
              label="Sentiment"
              value={filter.sentiment}
              onChange={(sentiment) => setFilter({ ...filter, sentiment })}
              options={sentiments}
            />
          </div>
        </div>
        <div
          className="grid content-start gap-[5px] overflow-y-auto px-2 pb-2 [&::-webkit-scrollbar]:w-1"
          key={state}
          data-motion="reveal"
        >
          <ResultPages
            items={chats}
            key={JSON.stringify([filter, query])}
            label="Conversation pages"
            active={current}
            onPageChange={(first) => {
              set(first.id)

              if (conversationId) {
                go(page, null, true)
              }
            }}
          >
            {(items) =>
              items.map((c) => (
                <ConversationRow
                  key={c.id}
                  chat={c}
                  active={current === c}
                  reveal={selected === c.id && (requested?.id === c.id || id === "08.02")}
                  onSelect={() => choose(c)}
                />
              ))
            }
          </ResultPages>
        </div>
      </section>
      {current ? (
        <Conversation
          key={current.id}
          chat={current}
          move={move}
          choose={choose}
          reading={reading}
          onBack={clearSelection}
        />
      ) : (
        <div className="grid min-[1152px]:col-span-2 place-content-center">
          {filters ? (
            <EmptyState
              icon={SearchX}
              title="No matching conversations"
              description="Try another name, channel or message type."
              action="Clear filters"
              onClick={reset}
            />
          ) : (
            <EmptyState
              icon={Inbox}
              title={state === "Open" ? "You’re caught up" : "Nothing in " + state}
              description={
                queries.conversations.length
                  ? "Choose another tab to see your other conversations."
                  : "Comments and direct messages will appear here when they’re available."
              }
              action={data.selected ? "Show all workspaces" : otherTab}
              onClick={() => {
                if (data.selected) {
                  select("")
                } else if (queries.conversations.length) {
                  setState(queries.conversations[0].state)
                } else {
                  go("11.01")
                }
              }}
            />
          )}
        </div>
      )}
    </div>
  )
}
