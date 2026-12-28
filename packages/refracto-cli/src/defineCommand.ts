import { defineCommand as defineCittyCommand, type ArgsDef, type CommandContext } from "citty"

/** Every command has these, before or after its name. */
export const sharedOptions = {
  cwd: { type: "string", valueHint: "folder", description: "The project's folder, if it isn't the current one" },
  json: { type: "boolean", description: "Print one JSON document, for scripts and agents" }
} as const satisfies ArgsDef

type SharedOptions = typeof sharedOptions

interface Definition<Args extends ArgsDef> {
  description: string
  args: Args
  /** Only our own workflows use it, so the help and the suggestions leave it out. */
  isInternal?: boolean
  /** Returns the exit code. Without one, the command ends with 0. */
  run: (context: CommandContext<Args & SharedOptions>) => Promise<number | void>
}

/** Describes a command. Its code only loads when someone uses it, so the help is there at once. */
export function defineCommand<const Args extends ArgsDef>({ description, args, isInternal, run }: Definition<Args>) {
  return defineCittyCommand<Args & SharedOptions>({
    meta: { description, hidden: isInternal },
    args: { ...args, ...sharedOptions },
    run
  })
}
