import type { NamedRepository, RepositoryAccess, RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"
import { attempted } from "./attempted.ts"
import type { Reviewer } from "./signIn.ts"

/** Decides what someone may do in the project. */
export interface ProjectAccess {
  /** The answer can be a few minutes old, because every page and picture asks for it. */
  canOpen(reviewer: Reviewer): Promise<Permission>
  /** The answer is always new, so someone who just lost their access can't review any more. */
  canReview(reviewer: Reviewer): Promise<Permission>
}

/** Tells the page what would help: connecting an account, or asking someone else. */
export type Reason = "cannotPush" | "connectionExpired" | "notConnected" | "viewer"

/** With 403 or 404, they may not. With 503, nobody can tell right now. */
export type Permission =
  | { isGranted: true }
  | { isGranted: false; status: 403 | 404 | 503; message: string; reason?: Reason }

/** Says the same for a project that exists, so nobody can find out which ones do. */
export const NO_PROJECT = "There is no such project, or you can’t open it."

export const NOT_ANSWERING = "Refracto isn’t working right now. Try again in a minute."

export const notAnswering = (service: string) => `${service} isn’t answering right now. Try again in a minute.`

const deny = (reason: Reason, message: string): Permission => ({ isGranted: false, status: 403, message, reason })

/** Decides whether someone's own account at the repository's host may change the repository. An approval is a commit. */
export async function canCommit(
  reviewer: Reviewer,
  host: Pick<RepositoryHost, "address" | "name" | "readAccess">,
  repository: NamedRepository
): Promise<Permission> {
  const access = await readRepositoryAccess(reviewer, host, repository)

  if (access === "none") {
    return deny("notConnected", `Connect your ${host.name} account to review changes.`)
  }

  if (access === "expired") {
    return deny("connectionExpired", `Your ${host.name} account isn’t connected any more. Connect it again.`)
  }

  if (access === "silent") {
    return { isGranted: false, status: 503, message: notAnswering(host.name) }
  }

  return access.canPush
    ? { isGranted: true }
    : deny("cannotPush", `Only people who can push to ${repository.path} can review its changes.`)
}

/**
 * What someone's own account may do in the repository. It is "none" without an account, "expired" when they have to connect it
 * again, and "silent" when the host isn't answering.
 */
export async function readRepositoryAccess(
  { accounts }: Reviewer,
  host: Pick<RepositoryHost, "address" | "readAccess">,
  repository: NamedRepository
): Promise<RepositoryAccess | "expired" | "none" | "silent"> {
  const account = accounts.get(host.address)

  if (!account) {
    return "none"
  }

  const token = await attempted(account.findToken())

  if (token instanceof Error) {
    return "silent"
  }

  if (token === null) {
    return "expired"
  }

  const access = await attempted(host.readAccess(token, repository))

  return access === null || access instanceof Error ? "silent" : access
}
