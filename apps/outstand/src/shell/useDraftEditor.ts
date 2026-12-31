import { toast } from "@buildkitgg/shadcn/toast"
import { useEffect, useEffectEvent, useRef, useState } from "react"
import { DraftJournal } from "../adapters/draftJournal"
import {
  afterSave,
  canAutosave,
  draftConflict,
  independentDraft,
  samePost,
  type DraftEntry
} from "../application/draftRecovery"
import { validatePost } from "../application/savePost"
import type { Post } from "../domain/model"
import { isGuest } from "../guest/session"
import { editorFor } from "./postNavigation"
import type { Correction } from "./recordLocation"
import type { useOrganizationSession } from "./useOrganizationSession"
import type { usePageNavigation } from "./usePageNavigation"

export function editorPage(page: string) {
  return page.startsWith("03.") || ["04.03", "04.04", "04.05", "04.08", "04.09", "05.04"].includes(page)
}

function editsDraft(page: string) {
  return editorPage(page) || ["06.01", "06.02", "06.03", "06.08", "07.04"].includes(page)
}

type Store = ReturnType<typeof useOrganizationSession>

export function useDraftEditor(
  store: Store,
  page: string,
  postId: string | undefined,
  visit: ReturnType<typeof usePageNavigation>["visit"]
) {
  const { account, status, conflicted, snapshot, flush, writePost, reload } = store
  const contributor = account.session?.access === "Contributor"
  const [journal] = useState(() => new DraftJournal(account))
  const [initial] = useState(() => journal.restore(store.data))
  const [resumed, setResumed] = useState<DraftEntry>()
  const [entries, setEntries] = useState(initial)
  const latest = useRef(entries)
  const [unprotectedIds, setUnprotected] = useState(new Set<string>())
  const [online, setOnline] = useState(navigator.onLine)
  const [guestPost, selectGuestPost] = useState<Post>()
  const [busy, setBusy] = useState("")
  const saving = useRef(false)
  const entry = postId && editsDraft(page) ? entries.get(postId) : undefined
  const original = store.data.posts.find((p) => p.id === postId)

  const conflict = !!entry && (conflicted || (status === "Saved" && draftConflict(entry, original)))

  const failed = status !== "Saved" && status !== "Saving…"

  function update(id: string, value?: DraftEntry) {
    const next = new Map(latest.current)

    if (value) {
      next.set(id, value)
    } else {
      next.delete(id)
    }

    latest.current = next
    setEntries(next)
    const protectedEdit = journal.write(id, value)
    setUnprotected((ids) => {
      if (protectedEdit && !ids.has(id)) {
        return ids
      }

      const unsafe = new Set(ids)

      if (protectedEdit || !value) {
        unsafe.delete(id)
      } else {
        unsafe.add(id)
      }

      return unsafe
    })

    return protectedEdit
  }

  function stage(post: Post) {
    const saved = snapshot().data.posts.find((item) => item.id === post.id)
    const current = latest.current.get(post.id)

    if (current && samePost(current.post, post)) {
      return
    }

    if (!current && samePost(saved, post)) {
      return
    }

    if (current && !current.submitted && samePost(current.base, post)) {
      update(post.id)

      return
    }

    update(post.id, current ? { ...current, post } : { post, base: saved })
  }

  const protectOpenCopy = useEffectEvent((event: StorageEvent) => {
    if (event.newValue !== null || !event.key) {
      return
    }

    const id = journal.editorFor(event.key)
    const active = id ? latest.current.get(id) : undefined

    if (active) {
      update(active.post.id, active)
    }
  })

  useEffect(() => {
    const protect = (event: StorageEvent) => protectOpenCopy(event)
    window.addEventListener("storage", protect)

    return () => window.removeEventListener("storage", protect)
  }, [])

  function setDraft(post: Post) {
    stage(post)

    if (post.id !== postId) {
      void visit(page, { post: post.id }, true)
    }
  }

  function edit(post: Post, route = editorFor(post), correction?: Correction) {
    if (isGuest()) {
      selectGuestPost(post)

      return
    }

    const saved = snapshot().data.posts.find((p) => p.id === post.id)

    if (editsDraft(route) && !samePost(post, saved)) {
      stage(post)
    }

    void visit(route, { post: post.id, ...correction })
  }

  async function persist(post: Post, route?: string) {
    const automatic = route === undefined
    const id = post.id
    const start = automatic || editsDraft(page) ? latest.current.get(id) : undefined
    const url = location.href

    if (saving.current || !navigator.onLine || conflicted) {
      return
    }

    saving.current = true
    setBusy(id)

    try {
      if (snapshot().status === "Saving…" && !(await flush())) {
        return
      }

      if (start && start !== latest.current.get(id)) {
        return
      }

      const current = snapshot().data.posts.find((p) => p.id === id)

      if (start && draftConflict(start, current)) {
        toast.add({ title: "This post changed. Check your edits before saving." })

        return
      }

      const saved = writePost(post, automatic ? undefined : post.title + " / " + post.status)

      if (start) {
        update(id, { ...start, submitted: saved })
      }

      if (!(await flush())) {
        return
      }

      const working = start && latest.current.get(id)

      if (working && working.post !== start?.post) {
        update(id, afterSave(working, saved))

        return
      }

      if (working) {
        update(id)
      }

      if (route && location.href === url) {
        toast.add({ title: saved.title + " / " + saved.status })
        await visit(saved.status === "Scheduled" && post.status !== "Scheduled" ? "02.01" : route, { post: id })
      }

      return saved
    } finally {
      saving.current = false
      setBusy("")
    }
  }

  async function save(post: Post, route = "02.01") {
    const error = validatePost(post, contributor)

    if (error || !navigator.onLine) {
      toast.add({ title: error || "Reconnect to save your changes." })

      return
    }

    if (saving.current && !(await flush())) {
      return
    }

    return persist(post, route)
  }

  const automatic = useEffectEvent((pending: DraftEntry) => {
    if (latest.current.get(pending.post.id) === pending) {
      void persist(pending.post)
    }
  })

  // Let a draft finish syncing when the author moves back to the planner.
  const pending = Array.from(entries.values()).find((candidate) => {
    const { post } = candidate

    return (
      store.data.workspaces.some((w) => w.id === post.workspaceId) &&
      canAutosave(candidate) &&
      !draftConflict(
        candidate,
        store.data.posts.find((p) => p.id === post.id)
      )
    )
  })

  useEffect(() => {
    if (!online || busy || status !== "Saved" || !pending) {
      return
    }

    const timer = window.setTimeout(() => automatic(pending), 2000)

    return () => window.clearTimeout(timer)
  }, [pending, status, busy, online])

  useEffect(() => {
    const connection = () => setOnline(navigator.onLine)
    window.addEventListener("online", connection)
    window.addEventListener("offline", connection)

    return () => {
      window.removeEventListener("online", connection)
      window.removeEventListener("offline", connection)
    }
  }, [])

  useEffect(() => {
    if (!unprotectedIds.size) {
      return
    }

    function warn(event: BeforeUnloadEvent) {
      event.preventDefault()
    }

    window.addEventListener("beforeunload", warn)

    return () => window.removeEventListener("beforeunload", warn)
  }, [unprotectedIds])

  async function recover(choice: "copy" | "latest" | "retry") {
    if (!entry || busy) {
      return
    }

    const id = entry.post.id

    if (choice === "retry") {
      await persist(entry.post)

      return
    }

    if (!(await reload())) {
      toast.add({ title: "Couldn’t load the latest version. Try again." })

      return
    }

    const current = latest.current.get(id)

    if (!current || !snapshot().data.workspaces.some((w) => w.id === current.post.workspaceId)) {
      return
    }

    if (choice === "copy") {
      const copy = independentDraft(current.post)
      stage(copy)
      await visit(editorFor(copy), { post: copy.id }, true)
    } else if (!snapshot().data.posts.some((p) => p.id === id)) {
      await visit("02.01", null, true)
    }

    update(id)
  }

  const localDrafts = Array.from(entries.values(), ({ post }) => post).filter((post) =>
    store.data.workspaces.some((w) => w.id === post.workspaceId)
  )

  function resume(key: string) {
    const backup = journal.find(key, snapshot().data)

    if (!backup) {
      toast.add({ title: "That draft changed in another tab. Check the list again." })

      return
    }

    const id = backup.post.id
    const next = latest.current.has(id) ? { post: independentDraft(backup.post) } : backup
    setResumed(next)

    if (update(next.post.id, next)) {
      journal.discard(key)
    }

    void visit(editorFor(next.post), { post: next.post.id })
  }

  const recovery = entry
    ? {
        conflict,
        offline: !online,
        unsafe: unprotectedIds.has(entry.post.id),
        busy: busy === entry.post.id,
        failed,
        recover,
        restored: resumed === entry || initial.get(entry.post.id) === entry,
        automatic: canAutosave(entry)
      }
    : undefined

  return {
    edit,
    savingPost: busy,
    setDraft,
    save,
    recovery,
    localDrafts: {
      current: localDrafts,
      list: () => journal.available(snapshot().data),
      discard: (key: string) => journal.discard(key),
      resume
    },
    working: entry?.post,
    guestPost,
    discardDraft: (id: string) => update(id)
  }
}
