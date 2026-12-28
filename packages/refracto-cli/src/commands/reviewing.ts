import { defineCommand } from "../defineCommand.ts"
import { openProject } from "../openProject.ts"
import { readCount } from "../readOption.ts"
import { STORIES } from "./stories.ts"

const ALL = { type: "boolean", description: "Decide on every story" } as const

export const status = defineCommand({
  description: "See how the newest run stands, and what is left to review",
  args: {
    run: {
      type: "string",
      valueHint: "number",
      description: "Get the pictures of a pull request, and see how its run stands instead"
    },
    all: { type: "boolean", description: "List every story to look at, and not only as many as fit" }
  },
  run: async ({ args: { run, all, json } }) => {
    const pullRequest = readCount("run", run)

    const command = await import("../status.ts")

    if (pullRequest === undefined) {
      return command.status({ json, all })
    }

    const project = await openProject()

    return project.fetchRun(pullRequest, ({ run: fetched, ...places }) =>
      command.reportFetchedRun(fetched, places, { json, all, run: pullRequest })
    )
  }
})

export const review = defineCommand({
  description: "Go through everything that is open in the newest run",
  args: {},
  run: async ({ args: { json } }) => {
    const command = await import("../review.ts")

    return command.review({ json })
  }
})

export const approve = defineCommand({
  description: "Approve images of the newest run",
  args: { stories: STORIES, all: ALL },
  run: async ({ args }) => {
    const command = await import("../decide.ts")
    await command.approve(args._, args)
  }
})

export const reject = defineCommand({
  description: "Reject images and new accessibility issues of the newest run",
  args: { stories: STORIES, all: ALL },
  run: async ({ args }) => {
    const command = await import("../decide.ts")
    await command.reject(args._, args)
  }
})

export const ignore = defineCommand({
  description: "Ignore new accessibility issues of the newest run, with a reason",
  args: {
    stories: STORIES,
    all: ALL,
    reason: { type: "string", valueHint: "text", description: "Why you ignore them. Refracto always needs one" }
  },
  run: async ({ args }) => {
    const command = await import("../decide.ts")
    await command.ignore(args._, args)
  }
})
