import type { NamedRepository, RepositoryAccess, RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"
import type { RepositoryList } from "@better-apps/refracto/contracts/repositoryList"
import { attempted } from "./attempted.ts"
import { refuse } from "./sameSite.ts"
import type { Reviewer } from "./signIn.ts"

/** Decides what someone may do in the project. */
export interface ProjectAccess {
  /** The answer can be a few minutes old, because every page and picture asks for it. */
  canOpen(reviewer: Reviewer): Promise<Permission>
  /** The answer is always new, so someone who just lost their access can't review any more. */
  canReview(reviewer: Reviewer): Promise<Permission>
  /** Always new, too. Everyone who can open the project may write comments. */
  canComment(reviewer: Reviewer): Promise<Permission>
  /** Resolving a comment, or blocking an approval with one, takes a reviewer. It changes nothing in the repository. */
  canResolve(reviewer: Reviewer): Promise<Permission>
  /**
   * Whether they may learn the addresses of other people here. Guests, and people who come through the repository, may not. Never
   * rejects, and while nobody can tell, the answer is no.
   */
  canSeeAddresses(reviewer: Reviewer): Promise<boolean>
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

export type Refusal = Exclude<Permission, { isGranted: true }>

export const isRefusal = <Found extends object>(found: Found | Refusal): found is Refusal => "isGranted" in found

export const refuseWith = ({ status, message, reason }: Refusal) => refuse(status, message, reason)

const deny = (reason: Reason, message: string): Refusal => ({ isGranted: false, status: 403, message, reason })

/** Decides whether someone's own account at the repository's host may change the repository. An approval is a commit. */
export async function canCommit(
  reviewer: Reviewer,
  host: Pick<RepositoryHost, "address" | "name" | "readAccess">,
  repository: NamedRepository
): Promise<Permission> {
  const access = await needRepositoryAccess(reviewer, host, repository, "to review changes")

  if ("isGranted" in access) {
    return access
  }

  return access.canPush ? { isGranted: true } : cannotPush(repository.path, "review its changes")
}

/** Reads what someone may do in the repository, or says why nobody can tell. The purpose is the end of a sentence. */
export async function needRepositoryAccess(
  reviewer: Reviewer,
  host: Pick<RepositoryHost, "address" | "name" | "readAccess">,
  repository: NamedRepository,
  purpose: string
): Promise<RepositoryAccess | Refusal> {
  const access = await readRepositoryAccess(reviewer, host, repository)

  return access instanceof Object ? access : explain(access, host.name, purpose)
}

/** Why someone's own account at a service is of no use right now. */
type NoAccount = "expired" | "none" | "silent"

function explain(problem: NoAccount, service: string, purpose: string): Refusal {
  if (problem === "none") {
    return deny("notConnected", `Connect your ${service} account ${purpose}.`)
  }

  return problem === "expired"
    ? disconnected(service)
    : { isGranted: false, status: 503, message: notAnswering(service) }
}

/** The purpose is the end of a sentence, such as "review its changes". */
export const cannotPush = (repository: string, purpose: string) =>
  deny("cannotPush", `Only people who can push to ${repository} can ${purpose}.`)

export const disconnected = (service: string) =>
  deny("connectionExpired", `Your ${service} account isn’t connected any more. Connect it again.`)

/** Opens everything that someone's own account at the service can see. */
export async function needRepositories(
  reviewer: Reviewer,
  host: Pick<RepositoryHost, "address" | "name" | "repositories">,
  purpose: string
): Promise<RepositoryList | Refusal> {
  const found = await needToken(reviewer, host, purpose)

  return isRefusal(found) ? found : host.repositories(found.token)
}

/** Finds what someone's own account at the service takes, or says why there is nothing. */
export async function needToken(
  reviewer: Reviewer,
  host: Pick<RepositoryHost, "address" | "name">,
  purpose: string
): Promise<{ token: string } | Refusal> {
  const found = await findToken(reviewer, host)

  return found instanceof Object ? found : explain(found, host.name, purpose)
}

async function findToken(
  { accounts }: Reviewer,
  { address }: Pick<RepositoryHost, "address">
): Promise<{ token: string } | NoAccount> {
  const account = accounts.get(address)

  if (!account) {
    return "none"
  }

  const token = await attempted(account.findToken())

  if (token instanceof Error) {
    return "silent"
  }

  return token === null ? "expired" : { token }
}

/**
 * What someone's own account may do in the repository. It is "none" without an account, "expired" when they have to connect it
 * again, and "silent" when the host isn't answering.
 */
export async function readRepositoryAccess(
  reviewer: Reviewer,
  host: Pick<RepositoryHost, "address" | "readAccess">,
  repository: NamedRepository
): Promise<RepositoryAccess | NoAccount> {
  const found = await findToken(reviewer, host)

  if (!(found instanceof Object)) {
    return found
  }

  const access = await attempted(host.readAccess(found.token, repository))

  return access === null || access instanceof Error ? "silent" : access
}
