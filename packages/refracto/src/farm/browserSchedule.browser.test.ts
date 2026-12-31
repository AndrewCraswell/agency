import { expect, it } from "vite-plus/test"
import { browserModes, selectedBrowsers } from "../contracts/browserModes.ts"
import { summarizeRun } from "../engine/gate.ts"
import { createProject } from "../fixtures/fakeProject.ts"
import { startLocalFarm } from "../fixtures/localFarm.ts"
import { readMachineProgram } from "./machineProgram.ts"

it("keeps the same baselines for all six modes across a shared and a dedicated farm", async () => {
  const farm = await startLocalFarm()
  const project = await createProject()
  const viewport = { width: 400, height: 300 }

  const modes = browserModes({
    light: { viewport, browsers: ["chrome", "firefox", "edge", "safari"] },
    dark: { viewport, colorScheme: "dark" },
    mobile: { viewport: { width: 300, height: 500 } }
  })

  const program = await readMachineProgram(selectedBrowsers(modes))

  const run = (machines: number) =>
    project.run(
      { test: 'root.innerHTML="<p>Hello</p>"' },
      {
        modes,
        blobs: farm.images,
        farm: async (browserCounts) => farm.open({ browserCounts, machines, program, targetMs: 1, isPartial: false })
      }
    )

  const first = await run(1)
  expect(summarizeRun(first)).toMatchObject({ new: 6, failed: 0 })
  await project.acceptEverything(first)
  const next = await run(6)
  expect(next.environment).toEqual(first.environment)
  expect(summarizeRun(next)).toMatchObject({ unchanged: 6, failed: 0 })
  expect(farm.problems).toEqual([])
}, 120000)
