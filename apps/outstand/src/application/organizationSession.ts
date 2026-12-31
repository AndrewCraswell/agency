import type { z } from "zod"
import type { Observation } from "../domain/analytics"
import {
  emptyOrganization,
  type organizationResponse,
  type revisionResponse,
  type Organization,
  type Post
} from "../domain/model.ts"
import type { Snapshot } from "./ports"
import { selectWorkspace, type SelectionArea } from "./preferences.ts"
import { resourceChanges, type Change } from "./resourceChanges.ts"
import type { ReviewInput } from "./reviewInput"
import { savePost } from "./savePost.ts"

type Opened = z.infer<typeof organizationResponse> & { validator?: string }

export type Account = Omit<Opened, "revision" | "document">

export type MetricImport = { workspaceId?: string; channel?: string } & (
  | { source: "file"; rows: Observation[] }
  | { source: "sample" }
)

export type Operation =
  | { kind: "review"; data: Omit<ReviewInput, "revision"> }
  | { kind: "metrics"; data: MetricImport }
  | { kind: "reports" }

export interface OrganizationTransport {
  open(signal: AbortSignal, previous?: Account, cached?: Snapshot): Promise<Opened | undefined>
  commit(account: Account, batch: { since: number; changes: Change[] }): Promise<z.infer<typeof revisionResponse>>
  execute(account: Account, revision: number, operation: Operation): Promise<Snapshot>
}

type State = {
  account: Account
  data: Organization
  version: number
  load: "pending" | "ready" | "failed"
  status: string
  conflicted: boolean
  expired: boolean
}

export class SignInRequired extends Error {
  constructor() {
    super("Your session expired. Sign in again to save your edits.")
  }
}

export class StaleOrganization extends Error {
  constructor() {
    super("Organization changed in another tab. Download your work before reloading.")
  }
}

export class OrganizationSession {
  private readonly transport: OrganizationTransport
  private state: State = {
    account: { choices: [], demo: true, preview: false, email: "", connected: false },
    data: emptyOrganization(""),
    version: 0,
    load: "pending",
    conflicted: false,
    expired: false,
    status: "Saved"
  }
  private base = this.state.data
  private generation = 0
  private queue = Promise.resolve(true)
  private readonly listeners = new Set<() => void>()

  constructor(transport: OrganizationTransport) {
    this.transport = transport
  }

  snapshot = () => this.state

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)

    return () => {
      this.listeners.delete(listener)
    }
  }

  private update(changes: Partial<State>) {
    this.state = { ...this.state, ...changes }

    for (const notify of this.listeners) {
      notify()
    }
  }

  async open(signal: AbortSignal) {
    if (this.state.load === "failed") {
      this.update({ load: "pending" })
    }

    try {
      const loaded = await this.transport.open(signal)

      if (!loaded || signal.aborted) {
        return
      }

      const { document, revision, ...account } = loaded
      this.base = document
      this.update({ account, data: document, version: revision, load: "ready" })
    } catch {
      if (!signal.aborted) {
        this.update({ load: "failed" })
      }
    }
  }

  async refresh(signal: AbortSignal) {
    const before = this.state
    const session = before.account.session

    if (!session || before.account.demo || before.status !== "Saved") {
      return
    }

    await this.loadLatest(signal, before, true)
  }

  reload = async () => {
    if (this.state.status === "Saving…" && !(await this.flush())) {
      return false
    }

    try {
      return await this.loadLatest(new AbortController().signal, this.state, false)
    } catch {
      return false
    }
  }

  private async loadLatest(signal: AbortSignal, before: State, onlyNewer: boolean) {
    const latest = await this.transport.open(
      signal,
      onlyNewer ? before.account : undefined,
      onlyNewer ? { revision: before.version, document: this.base } : undefined
    )

    const session = before.account.session

    if (
      !latest ||
      signal.aborted ||
      before !== this.state ||
      latest.revision < before.version ||
      (onlyNewer &&
        latest.revision === before.version &&
        latest.validator === before.account.validator &&
        latest.session?.access === session?.access &&
        latest.session?.role === session?.role) ||
      latest.sampleId !== before.account.sampleId ||
      latest.demo !== before.account.demo ||
      latest.session?.organizationId !== session?.organizationId ||
      latest.session?.user !== session?.user ||
      latest.session?.workspaceId !== session?.workspaceId
    ) {
      return false
    }

    const { document, revision, ...account } = latest
    this.base = document
    this.queue = Promise.resolve(true)
    this.update({ data: document, version: revision, account, conflicted: false, expired: false, status: "Saved" })

    return true
  }

  flush = async () => {
    for (;;) {
      const latest = this.queue
      const ok = await latest

      if (latest === this.queue) {
        return ok
      }
    }
  }

  retrySave = async () => {
    const { status, conflicted, data } = this.state

    if (conflicted) {
      return false
    }

    if (status !== "Saving…" && status !== "Saved") {
      this.queueChange(data)
    }

    return this.flush()
  }

  change = <Result>(edit: (document: Organization) => Result, event?: string) => {
    const next = structuredClone(this.state.data)
    const result = edit(next)

    if (result !== false) {
      this.queueChange(next, event)
    }

    return result
  }

  writePost = (post: Post, event?: string) => {
    const { data, account } = this.state
    const next = { ...data, posts: data.posts.slice() }
    const result = savePost(next, structuredClone(post), account.session?.access === "Contributor")
    this.queueChange(next, event)

    return result
  }

  setPreference = (key: string, value: string) => {
    const { data } = this.state

    if (data.preferences[key] !== value) {
      this.queueChange({ ...data, preferences: { ...data.preferences, [key]: value } })
    }
  }

  selectClient = (id: string, area?: SelectionArea) => {
    const { data } = this.state
    const next = { ...data, preferences: { ...data.preferences } }

    if (selectWorkspace(next, id, area)) {
      this.queueChange(next)
    }
  }

  private queueChange(next: Organization, event?: string) {
    if (event) {
      next.events = [event.slice(0, 240), ...next.events].slice(0, 150)
    }

    const pending = ++this.generation
    this.update({ data: next, status: "Saving…" })
    this.queue = this.enqueue(this.queue, next, pending)
  }

  private async enqueue(previous: Promise<boolean>, next: Organization, pending: number) {
    await previous

    try {
      return await this.persist(next, pending)
    } catch (error) {
      const offline = error instanceof TypeError || (error instanceof Error && error.name === "TimeoutError")
      const message = error instanceof Error ? error.message : "Save failed"
      this.update({
        status: offline ? "Couldn’t confirm your save. Check your connection and try again." : message,
        expired: error instanceof SignInRequired,
        conflicted: this.state.conflicted || error instanceof StaleOrganization
      })

      return false
    }
  }

  private async persist(next: Organization, pending: number) {
    if (this.state.conflicted) {
      throw new StaleOrganization()
    }

    if (pending !== this.generation) {
      return true
    }

    const { account, version } = this.state
    // A preceding save may have created alerts after this edit was queued.
    const read = new Set(next.alerts.filter((item) => item.read).map((item) => item.id))
    const alerts = this.base.alerts.map((item) => (read.has(item.id) ? { ...item, read: true } : item))
    const submitted = { ...next, alerts }

    const saved = await this.transport.commit(account, {
      since: version,
      changes: resourceChanges(this.base, submitted, account.demo)
    })

    this.base = { ...submitted, alerts: saved.alerts, audit: saved.audit }

    if (saved.document) {
      if (pending !== this.generation) {
        throw new StaleOrganization()
      }

      this.base = saved.document
    }

    if (pending === this.generation) {
      this.update({
        version: saved.revision,
        expired: false,
        data: { ...this.base, accounts: this.state.data.accounts },
        status: "Saved"
      })
    } else {
      this.update({ version: saved.revision })
    }

    return true
  }

  refreshAccounts = (workspaceId: string, accounts: Organization["accounts"]) => {
    const data = this.state.data
    this.update({
      data: { ...data, accounts: [...data.accounts.filter((a) => a.workspaceId !== workspaceId), ...accounts] }
    })
  }

  private async execute(operation: Operation) {
    if (!(await this.flush())) {
      throw new Error("Save your changes before trying again.")
    }

    const start = this.generation
    const { account, version } = this.state
    const state = await this.transport.execute(account, version, operation)

    if (start !== this.generation || this.state.version > state.revision) {
      throw new Error("The workspace changed during the update. Reload to see the latest results.")
    }

    this.base = state.document
    this.update({ version: state.revision, data: state.document, status: "Saved" })

    return state
  }

  decideReview = (data: Omit<ReviewInput, "revision">) => this.execute({ kind: "review", data })
  importMetrics = (data: MetricImport) => this.execute({ kind: "metrics", data })
  prepareReports = () => this.execute({ kind: "reports" })
}
