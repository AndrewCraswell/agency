import { parseArgs } from "node:util"
import { findClosestNames } from "@better-apps/refracto/closestNames"
import { CommandError } from "@better-apps/refracto/commandError"
import type { CommandDef, CommandMeta, SubCommandsDef } from "citty"

// Each command takes other options, and only this type can hold them all. citty's own list of commands uses it, too.
// oxlint-disable-next-line typescript/no-explicit-any
export type AnyCommand = CommandDef<any>

export interface FoundCommand {
  command: AnyCommand
  /** What people type for it, such as `refracto failures record`. */
  name: string
  /** What is left for the command itself. */
  rest: readonly string[]
}

/** Finds the command that someone typed. The options that every command has can come before its name. */
export async function findCommand(root: AnyCommand, args: readonly string[]): Promise<FoundCommand> {
  const { tokens } = parseArgs({
    args: [...args],
    options: { cwd: { type: "string" } },
    allowPositionals: true,
    strict: false,
    tokens: true
  })

  const names = tokens.flatMap((token) => (token.kind === "positional" ? [token] : []))
  const used = new Set<number>()
  let command = root
  let name = "refracto"

  for (const { index, value } of names) {
    const commands = await resolve(command.subCommands)

    if (!commands) {
      break
    }

    const next = Object.hasOwn(commands, value) ? await resolve(commands[value]) : undefined

    if (!next) {
      const listed = await listCommands(commands)

      throw describeUnknown(
        value,
        name,
        listed.map((entry) => entry.name)
      )
    }

    command = next
    name = `${name} ${value}`
    used.add(index)
  }

  return { command, name, rest: args.filter((_arg, index) => !used.has(index)) }
}

/** Lists the commands that are for people, without the internal ones. */
export async function listCommands(
  commands: SubCommandsDef
): Promise<{ name: string; command: AnyCommand; meta?: CommandMeta }[]> {
  const listed = await Promise.all(
    Object.entries(commands).map(async ([name, definition]) => {
      const command: AnyCommand = await resolve(definition)

      return { name, command, meta: await resolve(command.meta) }
    })
  )

  return listed.filter(({ meta }) => !meta?.hidden)
}

/** citty lets a definition be a value, a promise, or a function that gives one. */
export async function resolve<T>(value: T | Promise<T> | (() => T | Promise<T>)): Promise<T> {
  return value instanceof Function ? value() : value
}

function describeUnknown(typed: string, group: string, names: readonly string[]): CommandError {
  const [closest] = findClosestNames(typed, names)

  if (closest) {
    return new CommandError(`There is no command ${typed}. Did you mean ${closest}?`, {
      code: "unknownCommand",
      next: `${group} ${closest}`
    })
  }

  // Every story ID has these, so this is someone who wants to capture a story.
  return typed.includes("--")
    ? new CommandError(`There is no command ${typed}. To capture only this story, put run in front of it.`, {
        code: "unknownCommand",
        next: `refracto run ${typed}`
      })
    : new CommandError(`There is no command ${typed}.`, { code: "unknownCommand", next: `${group} --help` })
}
