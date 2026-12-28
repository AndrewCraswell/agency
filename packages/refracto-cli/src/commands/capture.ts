import { defineCommand } from "../defineCommand.ts"
import { readCount, readPart } from "../readOption.ts"
import { STORIES } from "./sharedArguments.ts"

export const run = defineCommand({
  description: "Take pictures of every story, or only the ones you name, and compare them",
  args: {
    stories: STORIES,
    buildDir: { type: "string", valueHint: "folder", description: "Use a Storybook that is already built" },
    workers: { type: "string", valueHint: "count", description: "How many stories to capture at once" },
    accessibility: { type: "boolean", default: true, negativeDescription: "Skip the accessibility checks" },
    onlyChanged: {
      type: "boolean",
      description: "Capture only what can have changed since the last run that captured every story"
    },
    part: {
      type: "string",
      valueHint: "index/count",
      description: "Capture only one share of the stories, such as 2/4"
    }
  },
  run: async ({ args }) => {
    const { buildDir, accessibility, onlyChanged, json } = args
    const workers = readCount("workers", args.workers)
    const part = readPart(args.part)
    const command = await import("../run.ts")

    return command.run(args._, { buildDir, accessibility, onlyChanged, json, workers, part })
  }
})
