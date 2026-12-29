import { defineCommand } from "citty"
import { connect, login, logout, whoami } from "./account.ts"
import { run } from "./capture.ts"
import { comments } from "./comments.ts"
import { failures } from "./failures.ts"
import { accessibility, components, diff, open, pictures, runs, search } from "./looking.ts"
import { notifications } from "./notifications.ts"
import { domains, organizations, people, projects, teams } from "./organization.ts"
import { reviewers } from "./reviewers.ts"
import { approve, flaky, ignore, reject, review, show, status } from "./reviewing.ts"
import { settings } from "./settings.ts"
import { init } from "./setup.ts"
import { ci } from "./workflows.ts"

/** The commands in the order that the overview shows them. */
export const COMMAND_GROUPS = {
  Capture: { run, init },
  Review: { status, show, review, approve, reject, ignore, flaky, comments, reviewers },
  "Look around": { runs, notifications, accessibility, components, search, open, pictures, diff },
  "Set up": { login, logout, whoami, connect, organizations, domains, projects, teams, people, settings, failures },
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
    flaky,
    comments,
    reviewers,
    runs,
    notifications,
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
    organizations,
    domains,
    projects,
    teams,
    people,
    settings,
    failures,
    ci
  }
})
