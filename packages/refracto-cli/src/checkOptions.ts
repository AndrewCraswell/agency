import { parseArgs, type ParseArgsOptionsConfig } from "node:util"
import { findClosestNames } from "@better-apps/refracto/closestNames"
import { CommandError } from "@better-apps/refracto/commandError"
import type { ArgsDef } from "citty"
import { kebabCase } from "es-toolkit"

/**
 * Stops a command that has an option or a name too many. citty ignores those, and takes the last one of an option that is
 * there twice. A mistyped `--al` would then do something else than the person asked for.
 */
export function checkOptions(rawArgs: readonly string[], definitions: ArgsDef, help: string): void {
  const options = listOptions(definitions)
  // Without `strict`, Node leaves every problem to the code below, which can say what the person meant.
  const { tokens } = parseArgs({ args: [...rawArgs], options, allowPositionals: true, strict: false, tokens: true })
  const found = new Set<string>()

  const refuse = (message: string) => new CommandError(message, { code: "invalidOption", next: help })

  for (const token of tokens) {
    if (token.kind !== "option") {
      continue
    }

    const { name, rawName, value } = token
    const positiveName = name.replace(/^no-/, "")
    const known = !options[name] && options[positiveName]?.type === "boolean" ? positiveName : name
    const option = options[known]

    if (!option) {
      const [closest] = findClosestNames(name, Object.keys(options))
      const suggestion = closest ? ` Did you mean --${closest}?` : ""

      throw new CommandError(`There is no option ${rawName}.${suggestion}`, { code: "unknownOption", next: help })
    }

    if (found.has(known)) {
      throw refuse(`Use --${known} only once.`)
    }

    if (option.type === "boolean" && value !== undefined) {
      throw refuse(`${rawName} takes no value.`)
    }

    // After an option that needs a value, something with a dash is more likely the next option.
    if (option.type === "string" && (value === undefined || (!token.inlineValue && value.startsWith("-")))) {
      throw refuse(`${rawName} needs a value.`)
    }

    found.add(known)
  }

  const names = tokens.flatMap((token) => (token.kind === "positional" ? [token.value] : []))
  checkNames(names, definitions, help)
  checkNeeded(names.length, found, definitions, help)
}

function checkNames(names: readonly string[], definitions: ArgsDef, help: string): void {
  const positionals = Object.values(definitions).filter(({ type }) => type === "positional")
  // citty has no word for several names, so the hint that the help shows says it, such as `stories...`.
  const takesSeveral = positionals.some(({ valueHint }) => valueHint?.endsWith("..."))
  const extra = names[positionals.length]

  if (extra !== undefined && !takesSeveral) {
    throw new CommandError(`This command has no use for ${extra}.`, { code: "unexpectedName", next: help })
  }
}

function checkNeeded(nameCount: number, options: ReadonlySet<string>, definitions: ArgsDef, help: string): void {
  const positionals = Object.entries(definitions).filter(([, { type }]) => type === "positional")

  const missing = [
    ...positionals.slice(nameCount).flatMap(([name, { required }]) => (required === false ? [] : [`<${name}>`])),
    ...Object.entries(definitions).flatMap(([name, { type, required }]) =>
      type !== "positional" && required && !options.has(kebabCase(name)) ? [`--${kebabCase(name)}`] : []
    )
  ]

  if (missing.length > 0) {
    throw new CommandError(`This command also needs ${missing.join(" and ")}.`, { code: "valueNeeded", next: help })
  }
}

/** Says what Node has to know about each option. What is `buildDir` in code is `--build-dir` for people. */
export function listOptions(definitions: ArgsDef): ParseArgsOptionsConfig {
  return Object.fromEntries(
    Object.entries(definitions).flatMap(([name, { type }]) =>
      type === "positional" ? [] : [[kebabCase(name), { type: type === "boolean" ? "boolean" : "string" }]]
    )
  )
}
