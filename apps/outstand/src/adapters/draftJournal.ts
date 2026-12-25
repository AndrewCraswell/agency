import { draftEntry, recoverDraft, type DraftEntry } from "../application/draftRecovery.ts"
import type { Account } from "../application/organizationSession"
import type { Organization } from "../domain/model"
import { scopeKey } from "./scope.ts"

const retention = 30 * 86400000
const namespace = "outstand:draft:"

export type Backup = { key: string; modified: number; entry: DraftEntry }

// Each write gets a fresh key. A duplicated tab may inherit the same pointer,
// but neither editor can erase a newer version written by the other.
export class DraftJournal {
  private readonly prefix: string
  private readonly active = new Map<string, string>()

  constructor(account: Account) {
    const scope = account.session ? scopeKey(account.session) : account.sampleId
    this.prefix = scope && account.session?.access !== "Reviewer" ? namespace + scope + ":" : ""
  }

  private read(key: string, data: Organization): Backup | undefined {
    if (!this.prefix || !key.startsWith(this.prefix)) {
      return
    }

    const modified = Number(key.slice(this.prefix.length).split(":")[0])

    if (!Number.isSafeInteger(modified) || modified < Date.now() - retention) {
      return
    }

    const raw = localStorage.getItem(key)

    if (!raw) {
      return
    }

    const parsed = draftEntry.safeParse(JSON.parse(raw))

    if (!parsed.success || !data.workspaces.some((w) => w.id === parsed.data.post.workspaceId)) {
      return
    }

    const entry = recoverDraft(
      parsed.data,
      data.posts.find((p) => p.id === parsed.data.post.id)
    )

    return entry ? { key, entry, modified } : undefined
  }

  private list(data: Organization) {
    const backups: Backup[] = []

    if (!this.prefix) {
      return backups
    }

    try {
      for (const key of Object.keys(localStorage)) {
        if (!key.startsWith(this.prefix)) {
          continue
        }

        try {
          const backup = this.read(key, data)

          if (backup) {
            backups.push(backup)
          } else if (Number(key.slice(this.prefix.length).split(":")[0]) < Date.now() - retention) {
            localStorage.removeItem(key)
          }
        } catch {
          // An unreadable record must not block the rest of the list.
        }
      }
    } catch {
      // A blocked storage area is reported to the author on the first edit.
    }

    return backups.sort((a, b) => b.modified - a.modified)
  }

  restore(data: Organization) {
    const entries = new Map<string, DraftEntry>()

    for (const { key, entry } of this.list(data)) {
      const id = entry.post.id

      try {
        if (sessionStorage.getItem(this.prefix + id) === key) {
          this.active.set(id, key)
          entries.set(id, entry)
        }
      } catch {
        break
      }
    }

    return entries
  }

  available(data: Organization) {
    return this.list(data).filter(({ key, entry }) => this.active.get(entry.post.id) !== key)
  }

  find(key: string, data: Organization) {
    try {
      return this.read(key, data)?.entry
    } catch {
      return undefined
    }
  }

  editorFor(key: string) {
    for (const [id, activeKey] of this.active) {
      if (key === activeKey) {
        return id
      }
    }
  }

  discard(key: string) {
    if (!this.prefix || !key.startsWith(this.prefix)) {
      return false
    }

    try {
      localStorage.removeItem(key)

      return true
    } catch {
      return false
    }
  }

  write(id: string, entry?: DraftEntry) {
    if (!this.prefix) {
      return false
    }

    try {
      const old = this.active.get(id)

      if (entry) {
        const key = this.prefix + Date.now() + ":" + crypto.randomUUID()
        localStorage.setItem(key, JSON.stringify(draftEntry.parse(entry)))
        this.active.set(id, key)
        sessionStorage.setItem(this.prefix + id, key)
      } else {
        this.active.delete(id)
        sessionStorage.removeItem(this.prefix + id)
      }

      return !old || this.discard(old)
    } catch {
      return false
    }
  }
}
