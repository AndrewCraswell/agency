import { defineCommand } from "../defineCommand.ts"

export const init = defineCommand({
  description: "Add Refracto to this repository",
  args: {
    yes: { type: "boolean", description: "Add everything without asking" }
  },
  run: async ({ args: { json, yes } }) => {
    const command = await import("../setup/init.ts")

    return command.init({ json, yes })
  }
})
