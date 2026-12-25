import { expect, it } from "vite-plus/test"
import { summarizeRun } from "../engine/gate.ts"
import { createProject, outcomeOf } from "../fixtures/fakeProject.ts"
import { startLocalFarm } from "../fixtures/localFarm.ts"
import { readMachineProgram } from "./machineProgram.ts"

it("captures the same on two machines of a farm as in this computer's own browser", async () => {
  const farm = await startLocalFarm()
  const project = await createProject()

  const stories = Object.fromEntries(
    Array.from({ length: 12 }, (_value, index) => [`story-${index}`, `root.innerHTML = "<h1>${index}</h1>"`])
  )

  const local = await project.run(stories)
  await project.acceptEverything(local)
  await Promise.all(
    local.results.map(async ({ outcome }) => {
      const image = outcome.status === "captured" ? outcome.visual.image : ""
      await farm.images.write(image, (await project.blobs.read(image))!)
    })
  )

  const run = await project.run(
    { ...stories, "story-3": `root.innerHTML = "<h1>Edited</h1>"` },
    { farm: await farm.open({ machines: 2, program: await readMachineProgram() }), blobs: farm.images }
  )

  expect(run.environment).toEqual(local.environment)
  expect(summarizeRun(run)).toMatchObject({ unchanged: 11, changed: 1, new: 0, failed: 0 })

  const edited = outcomeOf(run, "story-3/default")

  expect(edited).toMatchObject({ visual: { status: "changed", comparison: { status: "different" } } })
  expect(await farm.images.read(edited?.status === "captured" ? edited.visual.image : "")).not.toBeNull()
}, 60_000)

it("finishes the run when a machine stops with work in its hands", async () => {
  const farm = await startLocalFarm({ losesMachine: true })
  const project = await createProject()

  const run = await project.run(
    { calm: `root.innerHTML = "<h1>Calm</h1>"`, busy: `root.innerHTML = "<h1>Busy</h1>"` },
    { farm: await farm.open({ machines: 2, program: await readMachineProgram() }), blobs: farm.images }
  )

  expect(summarizeRun(run)).toMatchObject({ new: 2, failed: 0 })
}, 60_000)
