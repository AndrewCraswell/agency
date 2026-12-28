import { defineCommand } from "../defineCommand.ts"
import { readCount } from "../readOption.ts"

const DEFAULT_PORT = 6116

export const open = defineCommand({
  description: "Review runs in the browser",
  args: {
    port: { type: "string", valueHint: "number", description: `The port to use instead of ${DEFAULT_PORT}` },
    browser: { type: "boolean", default: true, negativeDescription: "Print the address without opening it" }
  },
  run: async ({ args: { browser, json, ...args } }) => {
    const port = readCount("port", args.port) ?? DEFAULT_PORT
    const command = await import("../openApp.ts")
    await command.openApp({ port, browser, json })
  }
})

export const diff = defineCommand({
  description: "Compare any two PNG files, and save a picture with the changes in red",
  args: {
    before: { type: "positional", required: true, description: "The older picture" },
    after: { type: "positional", required: true, description: "The newer picture" },
    output: {
      type: "string",
      valueHint: "file",
      description: "Where to save the changes, if not next to the newer picture"
    }
  },
  run: async ({ args: { before, after, output, json } }) => {
    const command = await import("../diff.ts")

    return command.diff(before, after, { output, json })
  }
})
