import type { Reviewer } from "./signIn.ts"

/** Decides what someone may do in the project. */
export interface ProjectAccess {
  /** The answer can be a few minutes old, because every page and picture asks for it. */
  canOpen(reviewer: Reviewer): Promise<Permission>
  /** The answer is always new, so someone who just lost their access can't review any more. */
  canReview(reviewer: Reviewer): Promise<Permission>
}

/** With 403 or 404, they may not. With 503, nobody can tell right now. */
export type Permission = { isGranted: true } | { isGranted: false; status: 403 | 404 | 503; message: string }

/** Says the same for a project that exists, so nobody can find out which ones do. */
export const NO_PROJECT = "There is no such project, or you can’t open it."

export const NOT_ANSWERING = "Refracto isn’t working right now. Try again in a minute."

/** Reading and approving still take the reviewer's own key to the repository. */
export const withoutKey = (hostName: string, repository: string): Permission => ({
  isGranted: false,
  status: 403,
  message: `You signed in without ${hostName}, so you can’t open the reviews of ${repository} yet.`
})
