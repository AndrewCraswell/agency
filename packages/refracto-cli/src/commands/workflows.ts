import { defineCommand as defineGroup } from "citty"
import { defineCommand } from "../defineCommand.ts"
import { openProject } from "../openProject.ts"
import { printJson } from "../output.ts"
import { showProgress } from "../showProgress.ts"

export const ci = defineGroup({
  meta: { description: "Share a run between several machines" },
  subCommands: {
    build: defineCommand({
      description: "Build the Storybook without taking pictures",
      args: {},
      run: async ({ args: { json } }) => {
        const project = await openProject()
        const storybook = await project.build(showProgress())

        if (json) {
          printJson({ storybook })
        }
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
        const project = await openProject()
        const parts = await project.countParts({ buildDir, accessibility, onlyChanged })
        // This is for a script either way, and on one line, because a workflow puts it into a variable.
        process.stdout.write(`${JSON.stringify(parts)}\n`)
      }
    }),
    merge: defineCommand({
      description: "Join the parts that several machines captured, and report them as one run",
      args: {},
      run: async ({ args: { json } }) => {
        const command = await import("../run.ts")

        return command.merge(json)
      }
    }),
    follow: defineCommand({
      description: "Save a run for the dashboard while another GitHub workflow captures it",
      args: {},
      isInternal: true,
      run: async ({ args: { json } }) => {
        const project = await openProject()
        const run = await project.follow(showProgress())

        if (json) {
          printJson({ run })
        }
      }
    })
  }
})
