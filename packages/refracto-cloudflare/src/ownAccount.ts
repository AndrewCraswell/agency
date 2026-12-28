import type { RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"
import { ReviewRefusedError } from "@better-apps/refracto/review/reviewRefused"
import { attempted } from "./attempted.ts"
import { isRefusal, needToken, notAnswering, type ProjectAccess, type Refusal } from "./projectAccess.ts"
import type { Reviewer } from "./signIn.ts"

/** The end of a sentence and a whole one, for people who may not do something. */
export interface Task {
  /** Such as "to start runs". */
  purpose: string
  /** For someone whose role in the organization is in the way. */
  viewer: string
}

export interface OwnAccountPlace {
  repository: string
  host: Pick<RepositoryHost, "address" | "name">
  access: Pick<ProjectAccess, "canReview">
}

/** Says what someone wanted to do. Otherwise, a refusal is about reviews. */
export function refuseTask(
  refusal: Refusal,
  { purpose, viewer }: Task,
  { host, repository }: Pick<OwnAccountPlace, "host" | "repository">
): Refusal {
  const messages = {
    cannotPush: `On ${host.name}, you can look at ${repository} but not push to it.`,
    connectionExpired: refusal.message,
    notConnected: `Connect your ${host.name} account ${purpose}.`,
    viewer
  }

  return refusal.reason ? { ...refusal, message: messages[refusal.reason] } : refusal
}

/** Does something in a repository with the person's own account, or says why that isn't possible. */
export function ownAccount(place: OwnAccountPlace, reviewer: Reviewer, task: Task) {
  const { host, access } = place

  function fail(refusal: Refusal): never {
    const { reason, message } = refuseTask(refusal, task, place)

    throw reason ? new ReviewRefusedError(reason, message) : new Error(message)
  }

  async function findToken(): Promise<string> {
    const found = await needToken(reviewer, host, task.purpose)

    return isRefusal(found) ? fail(found) : found.token
  }

  return {
    fail,
    findToken,
    /** It takes the same permission as a push. */
    async needPush(): Promise<string> {
      const permission = await access.canReview(reviewer)

      return permission.isGranted ? findToken() : fail(permission)
    },
    /** People can't do anything with the reason why the service failed, so it stays in the log. */
    async ask<Answer>(question: Promise<Answer>): Promise<Answer> {
      const answer = await attempted(question)

      if (answer instanceof Error) {
        console.error("The repository isn't answering.", answer)

        throw new Error(notAnswering(host.name))
      }

      return answer
    }
  }
}
