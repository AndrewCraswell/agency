import type { ArgsDef } from "citty"
import { kebabCase } from "es-toolkit"
import { colors } from "./colors.ts"
import { sharedOptions } from "./defineCommand.ts"
import { resolve, type AnyCommand } from "./findCommand.ts"

/** A name with what it does. */
type Row = readonly [name: string, description: string]

interface Section {
  heading: string
  rows: readonly Row[]
}

const HELP: Row = ["--help", "Show this help"]

/** Lists every command by what someone wants to do, below the opening. */
export async function describeCommands(
  groups: Readonly<Record<string, Record<string, AnyCommand>>>,
  opening: string
): Promise<string> {
  const sections = await Promise.all(
    Object.entries(groups).map(async ([heading, commands]) => ({ heading, rows: await listCommands(commands) }))
  )

  return joinSections("refracto <command>", opening, [
    ...sections,
    { heading: "Options for every command", rows: [...listOptions(sharedOptions), HELP] }
  ])
}

/** Explains one command, or lists the commands of a group. */
export async function describeCommand(name: string, command: AnyCommand): Promise<string> {
  const [meta, args, commands] = await Promise.all([
    resolve(command.meta),
    resolve<ArgsDef | undefined>(command.args),
    resolve(command.subCommands)
  ])

  const definitions = args ?? sharedOptions
  const usage = [name, ...(commands ? ["<command>"] : listNames(definitions))].join(" ")

  return joinSections(usage, meta?.description ?? "", [
    { heading: "Commands", rows: commands ? await listCommands(commands) : [] },
    { heading: "Names", rows: describeNames(definitions) },
    { heading: "Options", rows: [...listOptions(definitions), HELP] }
  ])
}

function joinSections(usage: string, description: string, sections: readonly Section[]): string {
  const filled = sections.filter(({ rows }) => rows.length > 0)
  const width = Math.max(...filled.flatMap(({ rows }) => rows.map(([name]) => name.length)))

  return [
    description,
    `${colors.bold("Usage")}\n  ${usage} [options]`,
    ...filled.map(({ heading, rows }) =>
      [colors.bold(heading), ...rows.map(([name, text]) => `  ${name.padEnd(width)}  ${colors.dim(text)}`)].join("\n")
    )
  ].join("\n\n")
}

function listCommands(commands: NonNullable<Awaited<AnyCommand["subCommands"]>>): Promise<Row[]> {
  return Promise.all(
    Object.entries(commands).map(async ([name, definition]): Promise<Row> => {
      const command: AnyCommand = await resolve(definition)
      const [meta, args] = await Promise.all([resolve(command.meta), resolve<ArgsDef | undefined>(command.args)])

      return [[name, ...listNames(args ?? {})].join(" "), meta?.description ?? ""]
    })
  )
}

/** Shows which names a command takes, in square brackets when it also works without them. */
function listNames(definitions: ArgsDef): string[] {
  return Object.entries(definitions).flatMap(([name, { type, required, valueHint = name }]) =>
    type === "positional" ? [required === false ? `[${valueHint}]` : `<${valueHint}>`] : []
  )
}

function describeNames(definitions: ArgsDef): Row[] {
  return Object.entries(definitions).flatMap(([name, { type, valueHint = name, description = "" }]): Row[] =>
    type === "positional" ? [[valueHint.replace("...", ""), description]] : []
  )
}

function listOptions(definitions: ArgsDef): Row[] {
  return Object.entries(definitions).flatMap(([name, option]): Row[] => {
    const typed = kebabCase(name)

    if (option.type === "positional") {
      return []
    }

    // Something that is on by itself is only worth typing to turn it off.
    if (option.type === "boolean" && option.negativeDescription) {
      return [[`--no-${typed}`, option.negativeDescription]]
    }

    return [[option.valueHint ? `--${typed} <${option.valueHint}>` : `--${typed}`, option.description ?? ""]]
  })
}
