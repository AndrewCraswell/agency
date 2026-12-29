#!/usr/bin/env node
import { CommandError, describeError } from "@better-apps/refracto/commandError"
import { parseArgs, runCommand } from "citty"
import { checkOptions } from "./checkOptions.ts"
import { colors } from "./colors.ts"
import { COMMAND_GROUPS, refracto } from "./commands/refracto.ts"
import { sharedOptions } from "./defineCommand.ts"
import { describeRefracto, readVersion } from "./describeRefracto.ts"
import { findCommand, resolve } from "./findCommand.ts"
import { describeCommand, describeCommands } from "./help.ts"
import { openHome } from "./home.ts"
import { findTextStream, keepOutputForJson, print, printJson } from "./output.ts"
import { drawProblem } from "./screens/drawProblem.ts"
import { readTerminal } from "./terminal/readTerminal.ts"

const args = process.argv.slice(2)

// What follows a bare `--` is a name, even when it looks like an option.
const options = args.slice(0, args.includes("--") ? args.indexOf("--") : args.length)
const isForScripts = options.includes("--json")

if (isForScripts) {
  keepOutputForJson()
}

try {
  process.exitCode = await start()
} catch (thrown) {
  const { error, nextReason, exitCode } = describeError(thrown)

  if (isForScripts) {
    printJson({ error })
  } else if (process.stderr.isTTY) {
    console.error(drawProblem({ ...error, nextReason }, await readTerminal(process.stderr)))
  } else {
    console.error([colors.red(error.message), ...(error.next ? [`Next: ${error.next}`] : [])].join("\n"))
  }

  process.exitCode = exitCode
}

/** Runs the command that someone typed. Returns the exit code. */
async function start(): Promise<number> {
  const { command, name, rest } = await findCommand(refracto, args)
  const help = `${name} --help`
  const wantsHelp = options.includes("--help") || options.includes("-h")

  if (command === refracto && options.includes("--version")) {
    const version = await readVersion()

    if (isForScripts) {
      printJson({ version })
    } else {
      print(version)
    }

    return 0
  }

  if (command === refracto && (wantsHelp || rest.length === 0)) {
    const home = wantsHelp ? null : await openHome(findTextStream())
    print(home ?? (await describeCommands(COMMAND_GROUPS, await describeRefracto(findTextStream()))))

    return 0
  }

  if (wantsHelp) {
    print(await describeCommand(name, command))

    return 0
  }

  // A plural noun lists, unless a verb follows it.
  const [commands, listing] = await Promise.all([resolve(command.subCommands), resolve(command.default)])
  const chosen = commands ? await resolve(commands[listing ?? ""]) : command

  if (!chosen) {
    throw new CommandError(`Name a command after ${name}.`, { code: "commandNeeded", next: help })
  }

  const definitions = (await resolve(chosen.args)) ?? {}
  checkOptions(rest, definitions, help)
  const { cwd } = parseArgs<typeof sharedOptions>([...rest], definitions)

  if (cwd) {
    process.chdir(cwd)
  }

  const { result } = await runCommand(chosen, { rawArgs: [...rest] })

  return Number(result ?? 0)
}
