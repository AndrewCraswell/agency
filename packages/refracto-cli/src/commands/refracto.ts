import { defineCommand } from "citty"
import { connect, login, logout, whoami } from "./account.ts"
import { run } from "./capture.ts"
import { failures } from "./failures.ts"
import { accessibility, components, diff, open, pictures, runs, search } from "./looking.ts"
import { approve, ignore, reject, review, show, status } from "./reviewing.ts"
import { init } from "./setup.ts"
import { ci } from "./workflows.ts"

/** The commands in the order that the overview shows them. */
export const COMMAND_GROUPS = {
  Capture: { run, init },
  Review: { status, show, review, approve, reject, ignore },
  "Look around": { runs, accessibility, components, search, open, pictures, diff },
  "Set up": { login, logout, whoami, connect, failures },
  "For workflows": { ci }
}

export const refracto = defineCommand({
  subCommands: {
    run,
    init,
    status,
    show,
    review,
    approve,
    reject,
    ignore,
    runs,
    accessibility,
    components,
    search,
    open,
    pictures,
    diff,
    login,
    logout,
    whoami,
    connect,
    failures,
    ci
  }
})
