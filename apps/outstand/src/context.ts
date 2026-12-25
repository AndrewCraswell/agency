import { type ModalManager } from "@buildkitgg/shadcn-modals-manager"
import { createContext, useContext } from "react"
import type { workspaceQueries } from "./application/workspaceQueries"
import { type Post, type Workspace } from "./domain/model"
import type { Correction, Navigate } from "./shell/recordLocation"
import type { useDraftEditor } from "./shell/useDraftEditor"
import { useOrganizationSession } from "./shell/useOrganizationSession"

export type Context = ReturnType<typeof useOrganizationSession> & {
  queries: ReturnType<typeof workspaceQueries>
  id: string
  requested: string
  title: string
  go: Navigate
  correction?: Correction
  conversationId?: string
  reveal: (page: string, record: string) => void
  highlighted: string
  recentSearches: string[]
  rememberSearch: (result: string) => void
  mediaId: string
  openAsset: (id: string) => void
  open: (name: string) => void
  back: () => void
  workspace: Workspace
  select: (id: string) => void
  workspaces: Workspace[]
  posts: Post[]
  draft: Post
  savingPost: string
  discardDraft: (id: string) => void
  localDrafts: ReturnType<typeof useDraftEditor>["localDrafts"]
  recovery: ReturnType<typeof useDraftEditor>["recovery"]
  edit: (post: Post, route?: string, correction?: Correction) => void
  setDraft: (p: Post) => void
  save: (p: Post, route?: string) => Promise<void>
  create: (format: Post["format"], day?: string, workspaceId?: string) => void
  modals: ModalManager
  nameOf: (id: string) => string
  now: Date
  weekOffset: number
  changeWeek: (offset: number) => void
  settings: (key: string, value: string) => void
}

export const State = createContext<Context | null>(null)

export function useOrganization() {
  const organization = useContext(State)

  if (!organization) {
    throw new Error("Open an organization first")
  }

  return organization
}
