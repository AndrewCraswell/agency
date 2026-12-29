import { defineCommand as defineGroup } from "citty"
import { defineCommand } from "../defineCommand.ts"
import { PROJECT, RUN } from "./sharedArguments.ts"

const PEOPLE = {
  type: "positional",
  required: false,
  valueHint: "people...",
  description: "The names or email addresses of people"
} as const

export const reviewers = defineGroup({
  meta: { description: "See who reviews a run, and ask people" },
  default: "list",
  subCommands: {
    list: defineCommand({
      description: "List who reviews a run, and what they said. Without --run, the newest one",
      args: { run: RUN, project: PROJECT },
      run: async ({ args }) => {
        const command = await import("../reviewers/reviewers.ts")
        await command.listReviewers(args)
      }
    }),
    add: defineCommand({
      description: "Ask people to review a run. The later runs of its pull request ask them, too",
      args: {
        people: PEOPLE,
        required: { type: "boolean", description: "The run waits until they approve it" },
        run: RUN,
        project: PROJECT
      },
      run: async ({ args }) => {
        const command = await import("../reviewers/reviewers.ts")
        await command.addReviewers(args._, args)
      }
    }),
    remove: defineCommand({
      description: "Take back that someone should review a run",
      args: { people: PEOPLE, run: RUN, project: PROJECT },
      run: async ({ args }) => {
        const command = await import("../reviewers/reviewers.ts")
        await command.removeReviewers(args._, args)
      }
    })
  }
})
