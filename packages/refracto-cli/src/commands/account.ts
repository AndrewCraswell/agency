import { defineCommand } from "../defineCommand.ts"

export const login = defineCommand({
  description: "Sign in with your browser",
  args: {
    address: { type: "string", valueHint: "address", description: "Your own dashboard instead of app.refracto.dev" },
    browser: { type: "boolean", default: true, negativeDescription: "Show the address and the code without opening it" }
  },
  run: async ({ args: { address, browser, json } }) => {
    const command = await import("../signIn/login.ts")

    return command.login({ address, browser, json })
  }
})

export const logout = defineCommand({
  description: "Sign out on this computer",
  args: {
    everywhere: { type: "boolean", description: "Also sign out your terminals on all other computers" }
  },
  run: async ({ args: { everywhere, json } }) => {
    const command = await import("../signIn/logout.ts")

    return command.logout({ everywhere, json })
  }
})

export const whoami = defineCommand({
  description: "See who is signed in",
  args: {},
  run: async ({ args: { json } }) => {
    const command = await import("../signIn/whoami.ts")

    return command.whoami({ json })
  }
})
