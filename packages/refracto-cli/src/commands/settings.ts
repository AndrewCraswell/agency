import { defineCommand as defineGroup } from "citty"
import { defineCommand } from "../defineCommand.ts"
import { readChoice, readCount, readPercent } from "../readOption.ts"
import { PROJECT, RECENT_RUNS } from "./sharedArguments.ts"

const NEVER = "never"

export const settings = defineGroup({
  meta: { description: "See what runs let pass, or change it in a pull request" },
  default: "show",
  subCommands: {
    show: defineCommand({
      description: "See what runs let pass",
      args: { project: PROJECT },
      run: async ({ args }) => {
        const command = await import("../settings.ts")
        await command.showSettings(args)
      }
    }),
    set: defineCommand({
      description: "Open a pull request that changes what runs let pass, or update the open one",
      args: {
        ignoreBelow: {
          type: "string",
          valueHint: "percent",
          description: "Ignore changes that cover less of the picture, such as 0.1. Use 0 to ignore nothing"
        },
        flakyAfter: {
          type: "string",
          valueHint: "number",
          description: `Call a story flaky when it was unstable in this many of the last ${RECENT_RUNS} runs, or ${NEVER}`
        },
        blockNewIssues: {
          type: "string",
          valueHint: "on|off",
          description: "Whether new accessibility issues need a decision"
        },
        project: PROJECT
      },
      run: async ({ args: { ignoreBelow, flakyAfter, blockNewIssues, ...args } }) => {
        const blocking = readChoice("block-new-issues", blockNewIssues, ["on", "off"])

        const changes = {
          ignoreBelowPercent: readPercent("ignore-below", ignoreBelow),
          flakyAfterRuns: flakyAfter === NEVER ? null : readCount("flaky-after", flakyAfter, RECENT_RUNS),
          blocksNewIssues: blocking === undefined ? undefined : blocking === "on"
        }

        const command = await import("../settings.ts")
        await command.changeSettings(changes, args)
      }
    })
  }
})
