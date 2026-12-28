import { defineCommand } from "citty"
import { run } from "./capture.ts"
import { failures } from "./failures.ts"
import { diff, open } from "./looking.ts"
import { approve, ignore, reject, review, status } from "./reviewing.ts"
import { ci } from "./workflows.ts"

/** The commands in the order that the overview shows them. */
export const COMMAND_GROUPS = {
  Capture: { run },
  Review: { status, review, approve, reject, ignore },
  "Look around": { open, diff },
  "Set up": { failures },
  "For workflows": { ci }
}

export const refracto = defineCommand({
  subCommands: { run, status, review, approve, reject, ignore, open, diff, failures, ci }
})
