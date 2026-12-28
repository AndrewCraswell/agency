import { z } from "zod"

const HEADS = "refs/heads/"

/** While pull requests wait in a merge queue, GitHub tries them on branches of its own. */
const QUEUE_BRANCHES = `${HEADS}gh-readonly-queue/`

/** What happened to the branches and tags of a repository. */
export const activitySchema = z.array(z.object({ activity_type: z.string(), ref: z.string() }))

/** Whether something reached a branch that people work on. */
export const isPush = ({ activity_type: type, ref }: z.infer<typeof activitySchema>[number]): boolean =>
  type !== "branch_deletion" && ref.startsWith(HEADS) && !ref.startsWith(QUEUE_BRANCHES)
