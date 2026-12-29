import { defineCommand as defineGroup } from "citty"
import { defineCommand } from "../defineCommand.ts"
import { STORIES } from "./sharedArguments.ts"

export const failures = defineGroup({
  meta: { description: "See which stories already fail on main, or record them" },
  default: "list",
  subCommands: {
    list: defineCommand({
      description: "List the stories of the newest run that already fail on main",
      args: {},
      run: async ({ args }) => {
        const command = await import("../failures.ts")
        await command.listFailures(args)
      }
    }),
    record: defineCommand({
      description: "Record how stories fail on main, so that they don't block other branches",
      args: { stories: STORIES, all: { type: "boolean", description: "Record every story that fails" } },
      run: async ({ args }) => {
        const command = await import("../failures.ts")
        await command.recordFailures(args._, args)
      }
    })
  }
})
