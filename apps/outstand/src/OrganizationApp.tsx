import { AlertRegion, createAlertManager } from "@buildkitgg/shadcn-alerts-manager"
import { createModalManager, ModalRenderer } from "@buildkitgg/shadcn-modals-manager"
import { Toaster } from "@buildkitgg/shadcn/toast"
import { FileQuestion } from "lucide-react"
import { Suspense, useEffect, useState } from "react"
import { scopeKey } from "./adapters/scope"
import { workspaceQueries } from "./application/workspaceQueries"
import { State } from "./context"
import { type Post } from "./domain/model"
import { busiestSlot, monday, createPost } from "./domain/posts"
import { catalog } from "./layout"
import { canOpen } from "./organization/access"
import { OrganizationAccess } from "./organization/OrganizationAccess"
import { download } from "./print"
import { ClientReview } from "./review/ClientReview"
import { isOverlay, PageOverlay } from "./shell/PageOverlay"
import { Picker } from "./shell/Picker"
import { defaultDraft } from "./shell/postNavigation"
import { recordKind, type Navigate } from "./shell/recordLocation"
import { themeStore } from "./shell/theme"
import { useDraftEditor } from "./shell/useDraftEditor"
import { useOrganizationSession } from "./shell/useOrganizationSession"
import { usePageNavigation } from "./shell/usePageNavigation"
import { workspaceShortcut } from "./shell/workspaceShortcut"
import { LoadingWorkspace, WorkspaceUnavailable } from "./shell/WorkspaceState"
import { EmptyState } from "./ui/EmptyState"

export function OrganizationApp({ id: requested }: { id: string }) {
  const store = useOrganizationSession()

  if (store.load === "pending") {
    return <LoadingWorkspace />
  }

  if (store.load === "failed") {
    return <WorkspaceUnavailable onRetry={store.retryOpen} />
  }

  const { session } = store.account

  return (
    <OpenOrganization key={session ? scopeKey(session) : store.account.sampleId} requested={requested} store={store} />
  )
}

function OpenOrganization({
  requested,
  store
}: {
  requested: string
  store: ReturnType<typeof useOrganizationSession>
}) {
  const { status } = store

  const [modals] = useState(() => createModalManager()),
    [alerts] = useState(() => createAlertManager())

  const [now, setNow] = useState(() => new Date())

  const [activeWeek, changeWeek] = useState<number>()
  const [entry] = useState(requested)

  const {
    id,
    target,
    invalid,
    previous,
    panel,
    setPanel,
    mediaId,
    openAsset,
    go: navigate,
    visit,
    back,
    close,
    reveal,
    highlighted,
    recentSearches,
    rememberSearch
  } = usePageNavigation(requested)

  const postId = target && "post" in target ? target.post : undefined
  const conversationId = target && "conversation" in target ? target.conversation : undefined
  const reportId = target && "report" in target ? target.report : undefined
  const correction = target && "channel" in target ? { channel: target.channel, attempt: target.attempt } : undefined

  const { working, guestPost, edit, setDraft, save, savingPost, recovery, localDrafts, discardDraft } = useDraftEditor(
    store,
    id,
    postId,
    visit
  )

  const post = working ?? guestPost ?? store.data.posts.find((p) => p.id === postId)

  const record =
    post ??
    store.data.conversations.find((c) => c.id === conversationId) ??
    store.data.reports.find((r) => r.id === reportId)

  const firstWorkspace = store.data.workspaces[0]?.id

  const scopedPlanner =
    ["02.04", "02.05", "02.07", "02.08", "02.09", "02.10", "02.11", "02.12"].includes(entry) &&
    (requested === entry || (isOverlay(id) && previous === entry)) &&
    store.data.preferences.plannerScope !== "all"

  const inboxWorkspace =
    (entry === "16.03" || entry === "16.04") && requested === entry && store.data.preferences.inboxScope !== "all"

  const approvalsWorkspace =
    (entry === "16.01" || entry === "16.02") && requested === entry && store.data.preferences.approvalsScope !== "all"

  const searchWorkspace = (id === "01.06" || id === "08.05") && !previous

  const scoped =
    (scopedPlanner || inboxWorkspace || approvalsWorkspace || searchWorkspace) && firstWorkspace && !store.data.selected
      ? { ...store.data, selected: firstWorkspace }
      : store.data

  const data =
    record && scoped.selected && record.workspaceId !== scoped.selected
      ? { ...scoped, selected: record.workspaceId }
      : scoped

  const queries = workspaceQueries(
    data,
    data.selected || (id === "01.03" || id === "08.05" ? data.workspaces[0]?.id : ""),
    entry === "09.15" ? "delivery" : undefined,
    reportId
  )

  const { workspaces, posts } = queries

  const title =
    ["09.10", "09.11", "09.14", "09.18"].includes(id) && queries.report
      ? queries.report.period + " report"
      : catalog.find((c) => c.id === id)?.title || "Outstand"

  const peak =
    entry === requested && ["02.13", "02.14", "16.05", "16.06", "16.11", "16.12"].includes(entry)
      ? busiestSlot(posts)
      : undefined

  const weekOffset =
    activeWeek ?? (peak ? Math.round((monday(new Date(peak.date)).getTime() - monday(now).getTime()) / 604800000) : 0)

  const workspace = workspaces.find((item) => item.id === record?.workspaceId) ?? workspaces[0] ?? data.workspaces[0]
  const base = post ?? defaultDraft(id, posts, workspace)

  const go: Navigate = (destination, selection = target, replace) => {
    const kind = recordKind(id)

    if (selection === undefined && kind === "report" && queries.report) {
      navigate(destination, { report: queries.report.id }, replace)

      return
    }

    if (selection === undefined && kind === "post" && posts.some((p) => p.id === base.id)) {
      navigate(destination, { post: base.id }, replace)

      return
    }

    navigate(destination, selection, replace)
  }

  function create(format: Post["format"], day = "", workspaceId = workspace?.id) {
    if (!workspaceId) {
      go("12.01")

      return
    }

    const p = createPost(format, workspaceId)

    if (day) {
      p.date = day + "T09:00"
    }

    edit(p)
  }

  function select(key: string) {
    if (store.account.session?.role === "Member") {
      return
    }

    function selectionArea() {
      if (id === "07.02") {
        return "approvals" as const
      }

      if (id === "08.01") {
        return "inbox" as const
      }

      if (id.startsWith("02.")) {
        return "planner" as const
      }
    }

    store.selectClient(key, selectionArea())

    if (target && key && key !== record?.workspaceId) {
      go(requested, null)
    }
  }

  useEffect(() => themeStore.start(), [])
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)

    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => {
    document.title = title + " | Outstand"

    function keyboard(e: KeyboardEvent) {
      if (panel || store.load !== "ready" || !workspace || store.account.session?.access === "Reviewer") {
        return
      }

      const shortcut = workspaceShortcut(e)

      if (shortcut && (shortcut !== "format" || canOpen("03.01", store.account.session))) {
        e.preventDefault()
        setPanel(shortcut)
      }
    }

    window.addEventListener("keydown", keyboard)

    return () => window.removeEventListener("keydown", keyboard)
  }, [panel, title, setPanel, store.account.session, store.load, workspace])
  useEffect(() => {
    if (status === "Saving…" || status === "Saved" || recovery) {
      return
    }

    const handle = alerts.error({
      title: status,
      dismissible: false,
      action: {
        label: "Download organization data",
        onClick: () => download("outstand.json", JSON.stringify(store.data, null, 2))
      }
    })

    return () => handle.dismiss()
  }, [alerts, status, store.data, recovery])

  function accessPage() {
    if (id === "join" || id === "organizations") {
      return <OrganizationAccess page={id} />
    }

    if (invalid || (target && (!record || !data.workspaces.some((item) => item.id === record.workspaceId)))) {
      return (
        <main className="grid place-content-center min-h-screen">
          <EmptyState
            icon={FileQuestion}
            title="This link is unavailable"
            description="The item may have been removed, or you may need to switch organizations."
            action="Go to Today"
            onClick={() => go("01.01", null, true)}
          />
        </main>
      )
    }

    if (store.account.session?.access === "Reviewer") {
      return <ClientReview />
    }

    if (!canOpen(id, store.account.session)) {
      return <OrganizationAccess page="denied" />
    }

    if (workspace && recordKind(id) === "report" && !queries.report) {
      return (
        <main className="grid place-content-center min-h-screen">
          <EmptyState
            icon={FileQuestion}
            title="No reports yet"
            description="Choose a workspace and a reporting period to start a report."
            action="View reports"
            onClick={() => go("09.07", null, true)}
          />
        </main>
      )
    }

    return null
  }

  const page = accessPage()

  const picker = panel || { "04.02": "format", "01.06": "search" }[id]

  return (
    <State.Provider
      value={{
        ...store,
        data,
        queries,
        requested,
        id,
        title,
        correction,
        conversationId,
        recovery,
        localDrafts,
        discardDraft,
        savingPost,
        go,
        open: setPanel,
        mediaId,
        openAsset,
        reveal,
        highlighted,
        recentSearches,
        rememberSearch,
        back,
        workspace,
        select,
        workspaces,
        posts,
        draft: base,
        edit,
        setDraft,
        save,
        create,
        modals,
        now,
        weekOffset,
        changeWeek,
        settings: store.setPreference,
        nameOf: (key) => data.workspaces.find((c) => c.id === key)?.name || ""
      }}
    >
      <Suspense fallback={<LoadingWorkspace />}>
        <div data-page={requested}>{page ?? <PageOverlay key={reportId} previous={previous} />}</div>
      </Suspense>
      {!page && picker && <Picker key={picker} panel={picker} close={close} />}
      <Toaster />
      <ModalRenderer manager={modals} />
      <AlertRegion manager={alerts} className="fixed top-3 right-3 max-w-sm z-50" />
    </State.Provider>
  )
}
