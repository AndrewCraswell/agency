import { defineCommand } from "../defineCommand.ts"
import { readCount } from "../readOption.ts"
import { PROJECT, RUN, STORIES } from "./sharedArguments.ts"

const ALL = { type: "boolean", description: "Decide on every story" } as const

export const status = defineCommand({
  description: "See how the newest run stands, and what is left to review",
  args: {
    run: RUN,
    all: { type: "boolean", description: "List every story to look at, and not only as many as fit" },
    project: PROJECT
  },
  run: async ({ args: { run, all, json, project } }) => {
    if (run === undefined && project === undefined) {
      const command = await import("../status.ts")

      return command.status({ json, all })
    }

    const [{ readOtherRun }, { reportOtherRun }] = await Promise.all([import("../otherRun.ts"), import("../status.ts")])

    return readOtherRun({ run, project }, (other) => reportOtherRun(other, { json, all }))
  }
})

export const show = defineCommand({
  description: "See one story: its pictures, its test, and its accessibility issues",
  args: {
    story: {
      type: "positional",
      required: true,
      description: "A story ID, or one with a mode, such as button--primary/dark"
    },
    area: { type: "string", valueHint: "number", description: "In a large picture, show another part that changed" },
    run: RUN,
    project: PROJECT
  },
  run: async ({ args: { area, json, project, run, story } }) => {
    const command = await import("../show.ts")

    return command.show(story, { json, area: readCount("area", area), run, project })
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
