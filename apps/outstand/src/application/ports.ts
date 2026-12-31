import type { Organization } from "../domain/model"

export type Snapshot = { revision: number; document: Organization }

export type Clock = () => Date

export type Failure = { failure: "invalid" | "tooLarge" | "forbidden" | "conflict"; message?: string }

export function failure(reason: Failure["failure"], message?: string): Failure {
  return { failure: reason, message }
}

export interface ResourceWriter {
  commit(batch: import("./resourceChanges").Commit): Promise<number | null>
}

export interface ReviewStore extends ResourceWriter {
  postsChanged(workspaceId: string, ids: string[], since: number): Promise<boolean>
}

export interface OrganizationStore extends ReviewStore {
  open(displayName: string, demo: boolean): Promise<Snapshot>
}

export interface OrganizationResources {
  roleEmails(workspaceId: string, role: "Admins" | "Editors"): Promise<string[]>
  canUseMedia(document: Organization): Promise<boolean>
  accounts(workspaceId: string): Promise<Organization["accounts"]>
}
