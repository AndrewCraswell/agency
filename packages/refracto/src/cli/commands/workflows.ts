import { defineCommand as defineGroup } from "citty"
import { defineCommand } from "../defineCommand.ts"

export const ci = defineGroup({
  meta: { description: "Share a run between several machines" },
  subCommands: {
    build: defineCommand({
      description: "Build the Storybook without taking pictures",
      args: {},
      run: async ({ args }) => {
        const command = await import("../runCommand.ts")
        await command.build(args)
      }
    }),
    parts: defineCommand({
      description: "Print the parts to share a run in, as a JSON list of values for run --part",
      args: {
        buildDir: { type: "string", required: true, valueHint: "folder", description: "The Storybook, already built" },
        accessibility: {
          type: "boolean",
          default: true,
          negativeDescription: "For runs that skip the accessibility checks"
        },
        onlyChanged: { type: "boolean", description: "For runs that capture only what can have changed" }
      },
      run: async ({ args: { buildDir, accessibility, onlyChanged } }) => {
        const command = await import("../printParts.ts")
        await command.printParts({ buildDir, accessibility, onlyChanged })
      }
    }),
    merge: defineCommand({
      description: "Join the parts that several machines captured, and report them as one run",
      args: {},
      run: async ({ args }) => {
        const command = await import("../merge.ts")

        return command.merge(args)
      }
    }),
    follow: defineCommand({
      description: "Save a run for the dashboard while another GitHub workflow captures it",
      args: {},
      run: async ({ args }) => {
        const command = await import("../follow.ts")
        await command.follow(args)
      }
    })
  }
})
