#!/usr/bin/env node
import { Command, CommanderError, InvalidArgumentError, Option } from "commander"
import colors from "picocolors"
import type { Decision } from "../contracts/runRecord.ts"
import { decide, type DecideFlags } from "./decide.ts"
import { openApp, type OpenFlags } from "./openApp.ts"
import { review } from "./review.ts"
import { run, type RunFlags } from "./runCommand.ts"

/** Refracto itself failed. Codes 0 and 1 report whether the Storybook passed. */
const EXIT_ERROR = 2

const program = new Command("refracto")
  .description("Visual regression testing for Storybook")
  .option("--cwd <folder>", "folder of the project to test", process.cwd())
  .exitOverride()
  .hook("preAction", (command) => process.chdir(command.opts<{ cwd: string }>().cwd))

program
  .command("run", { isDefault: true })
  .description("build the Storybook, capture every story, and compare it with its baseline")
  .option("--build-dir <folder>", "use a Storybook that is already built")
  .option("--workers <count>", "how many stories to capture at once", parseCount)
  .option("--no-accessibility", "skip accessibility checks")
  .action(async (flags: RunFlags) => {
    process.exitCode = await run(flags)
  })

program
  .command("open")
  .description("review runs in the browser")
  .option("--port <number>", "port for the review app", parseCount, 6116)
  .option("--no-browser", "print the address without opening it")
  .action(async (flags: OpenFlags) => {
    await openApp(flags)
  })

program
  .command("review")
  .description("go through the latest run in the terminal and accept or reject each result")
  .action(async () => {
    process.exitCode = await review()
  })

addDecisionCommand("accept", "accepted", "accept images from the latest run as the new baselines").addOption(
  new Option(
    "--failures",
    "record how stories already fail on main, so that they don't block other branches"
  ).conflicts("violations")
)
addDecisionCommand("reject", "rejected", "reject images from the latest run")

try {
  await program.parseAsync()
} catch (error) {
  if (!(error instanceof CommanderError)) {
    console.error(colors.red(error instanceof Error ? error.message : String(error)))
  }

  process.exitCode = error instanceof CommanderError && error.exitCode === 0 ? 0 : EXIT_ERROR
}

function addDecisionCommand(name: string, decision: Decision, description: string) {
  return program
    .command(name)
    .description(description)
    .argument("[stories...]", "story IDs, such as button--primary, or button--primary/dark for one mode")
    .option("--all", "decide on every story")
    .option("--violations", "decide on accessibility violations instead of images")
    .action(async (stories: string[], flags: DecideFlags) => {
      process.exitCode = await decide(decision, stories, flags)
    })
}

function parseCount(value: string): number {
  const count = Number(value)

  if (!Number.isInteger(count) || count < 1) {
    throw new InvalidArgumentError("Use a whole number above 0.")
  }

  return count
}
