import { defineCommand } from "citty"
import { connect, login, logout, whoami } from "./account.ts"
import { run } from "./capture.ts"
import { failures } from "./failures.ts"
import { diff, open } from "./looking.ts"
import { approve, ignore, reject, review, show, status } from "./reviewing.ts"
import { ci } from "./workflows.ts"

/** The commands in the order that the overview shows them. */
export const COMMAND_GROUPS = {
  Capture: { run },
  Review: { status, show, review, approve, reject, ignore },
  "Look around": { open, diff },
  "Set up": { login, logout, whoami, connect, failures },
  "For workflows": { ci }
}

export const refracto = defineCommand({
  subCommands: {
    run,
    status,
    show,
    review,
    approve,
    reject,
    ignore,
    open,
    diff,
    login,
    logout,
    whoami,
    connect,
    failures,
    ci
  }
})
