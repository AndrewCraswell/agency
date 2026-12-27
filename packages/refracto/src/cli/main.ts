#!/usr/bin/env node
import { Command, CommanderError, InvalidArgumentError } from "commander"
import colors from "picocolors"
import { findClosestNames } from "../closestNames.ts"
import type { RunPart } from "../engine/runParts.ts"
import { accept, ignore, reject } from "./decide.ts"
import { diff, type DiffFlags } from "./diff.ts"
import { fetchRun } from "./fetchRun.ts"
import { follow } from "./follow.ts"
import { merge } from "./merge.ts"
import { openApp, type OpenFlags } from "./openApp.ts"
import { printParts, type PartsFlags } from "./printParts.ts"
import { review } from "./review.ts"
import { build, run, type RunFlags } from "./runCommand.ts"
import { status, type StatusFlags } from "./status.ts"

/** Refracto itself failed. Codes 0 and 1 report whether the Storybook passed. */
const EXIT_ERROR = 2

const STORIES_HELP = "story IDs, such as button--primary, or button--primary/dark for one mode"

const program = new Command("refracto")
  .description("Visual regression testing for Storybook")
  .option("--cwd <folder>", "folder of the project to test", process.cwd())
  .exitOverride()
  .hook("preAction", (command) => process.chdir(command.opts<{ cwd: string }>().cwd))

program
  .command("run", { isDefault: true })
  .description("build the Storybook, capture every story or only the named ones, and compare them with their baselines")
  .argument("[stories...]", STORIES_HELP)
  .option("--build-dir <folder>", "use a Storybook that is already built")
  .option("--workers <count>", "how many stories to capture at once", parseCount)
  .option("--no-accessibility", "skip accessibility checks")
  .option("--only-changed", "capture only the stories that can have changed since the last run that captured them all")
  .option("--part <index/count>", "capture only one share of the stories, such as 2/4", parsePart)
  .action(async (names: string[], flags: RunFlags) => {
    checkCommandName(names)
    process.exitCode = await run(names, flags)
  })

program
  .command("build")
  .description("build the Storybook without capturing it, for several machines that share a run")
  .action(async () => {
    await build()
  })

program
  .command("parts")
  .description("print the parts that several machines can share a run in, as a JSON list for run --part")
  .requiredOption("--build-dir <folder>", "the Storybook, already built")
  .option("--no-accessibility", "for runs that skip accessibility checks")
  .option("--only-changed", "for runs that capture only the stories that can have changed")
  .action(async (flags: PartsFlags) => {
    await printParts(flags)
  })

program
  .command("merge")
  .description("join the parts that several machines captured, and report the result as one run")
  .action(async () => {
    process.exitCode = await merge()
  })

program
  .command("follow")
  .description("save a run for the dashboard while another GitHub workflow captures it")
  .action(async () => {
    await follow()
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
  .command("status")
  .description("say how the latest run stands, and how much is left to review")
  .option("--json", "print it for a script, with the paths of the pictures")
  .action(async (flags: StatusFlags) => {
    process.exitCode = await status(flags)
  })

program
  .command("fetch")
  .description("get the pictures of a pull request from GitHub, and say how its newest run stands")
  .argument("<number>", "the pull request's number", parseCount)
  .option("--json", "print it for a script, with the paths of the pictures")
  .action(async (pullRequest: number, flags: StatusFlags) => {
    process.exitCode = await fetchRun(pullRequest, flags)
  })

program
  .command("diff")
  .description("compare any two PNG files, and save a picture with the changes in red")
  .argument("<before>", "the older picture")
  .argument("<after>", "the newer picture")
  .option("--output <file>", "where to save the difference (default: next to the newer picture)")
  .option("--json", "print the result for a script")
  .action(async (before: string, after: string, flags: DiffFlags) => {
    process.exitCode = await diff(before, after, flags)
  })

program
  .command("review")
  .description("go through the latest run in the terminal and decide on each result")
  .action(async () => {
    process.exitCode = await review()
  })

addDecisionCommand("accept", "accept images from the latest run as the new baselines")
  .option("--failures", "record how stories already fail on main, so that they don't block other branches")
  .action(accept)

addDecisionCommand("ignore", "ignore new accessibility issues from the latest run")
  .option("--reason <text>", "why you ignore them")
  .action(ignore)

addDecisionCommand("reject", "reject images from the latest run")
  .option("--issues", "reject new accessibility issues instead of images")
  .action(reject)

try {
  await program.parseAsync()
} catch (error) {
  if (!(error instanceof CommanderError)) {
    console.error(colors.red(error instanceof Error ? error.message : String(error)))
  }

  process.exitCode = error instanceof CommanderError && error.exitCode === 0 ? 0 : EXIT_ERROR
}

/** Without a command, Refracto runs. A mistyped command would then be the name of a story, and start a build. */
function checkCommandName([name]: readonly string[]): void {
  if (name === undefined || program.args[0] === "run") {
    return
  }

  const [closest] = findClosestNames(
    name,
    program.commands.map((command) => command.name())
  )

  program.error(
    `error: unknown command '${name}'. ${
      closest ? `Did you mean ${closest}?` : `To capture only some stories, use \`refracto run ${name}\`.`
    }`
  )
}

function addDecisionCommand(name: string, description: string) {
  return program
    .command(name)
    .description(description)
    .argument("[stories...]", STORIES_HELP)
    .option("--all", "decide on every story")
}

function parsePart(value: string): RunPart {
  const [, index, count] = /^(\d+)\/(\d+)$/.exec(value)?.map(Number) ?? []

  if (!index || !count || index > count) {
    throw new InvalidArgumentError("Use the part's number and how many there are, such as 2/4.")
  }

  return { index, count }
}

function parseCount(value: string): number {
  const count = Number(value)

  if (!Number.isInteger(count) || count < 1) {
    throw new InvalidArgumentError("Use a whole number above 0.")
  }

  return count
}
