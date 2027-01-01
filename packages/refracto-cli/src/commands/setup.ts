import { defineCommand } from "../defineCommand.ts"
import { CAPTURE_ON } from "./sharedArguments.ts"

export const init = defineCommand({
  description: "Add Refracto to this repository",
  args: {
    captureOn: CAPTURE_ON,
    dashboard: { type: "string", valueHint: "url", description: "Dashboard project URL for this Storybook" },
    yes: { type: "boolean", description: "Add everything without asking" }
  },
  run: async ({ args: { json, yes, captureOn, dashboard } }) => {
    const command = await import("../setup/init.ts")

    return command.init({ json, yes, captureOn, dashboard })
  }
})
