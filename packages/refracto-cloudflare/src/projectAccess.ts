import type { Reviewer } from "./signIn.ts"

/** Decides what someone may do in the project. */
export interface ProjectAccess {
  /** The answer can be a few minutes old, because every page and picture asks for it. */
  canOpen(reviewer: Reviewer): Promise<Permission>
  /** The answer is always new, so someone who just lost their access can't review any more. */
  canReview(reviewer: Reviewer): Promise<Permission>
}

/** With 403, they may not. With 503, nobody can tell right now. */
export type Permission = { isGranted: true } | { isGranted: false; status: 403 | 503; message: string }
