import { expect, it } from "vite-plus/test"
import { planConnection } from "./connection.ts"

it("shares the network of a Linux build machine", () => {
  const { startArgs, options } = planConnection(4567, { platform: "linux", environment: { CI: "true" } })

  expect(startArgs).toContain("host")
  expect(startArgs).toContain("REFRACTO_PORT=4567")
  // Nobody else on the network may use the browser.
  expect(startArgs).toContain("REFRACTO_HOST=127.0.0.1")
  expect(options.exposeNetwork).toBeUndefined()
})

it.each([
  ["someone's Linux computer", "linux", {}],
  ["a Windows build machine", "win32", { CI: "true" }],
  ["a Mac", "darwin", {}]
] as const)("passes files on for %s", (_name, platform, environment) => {
  expect(planConnection(4567, { platform, environment })).toEqual({
    startArgs: ["--publish", "127.0.0.1:4567:3000"],
    options: { exposeNetwork: "<loopback>" }
  })
})
