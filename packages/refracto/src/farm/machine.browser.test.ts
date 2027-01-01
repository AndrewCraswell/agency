import { createServer } from "node:http"
import { isString } from "es-toolkit"
import { expect, it, onTestFinished } from "vite-plus/test"
import { summarizeRun } from "../engine/gate.ts"
import { createProject, outcomeOf } from "../fixtures/fakeProject.ts"
import { createFakeViteStorybook } from "../fixtures/fakeStorybook.ts"
import { startLocalFarm, launchTestMachine } from "../fixtures/localFarm.ts"
import { startHost } from "../fixtures/startHost.ts"
import { coordinateMachine } from "./githubMachine.ts"
import { readMachineProgram } from "./machineProgram.ts"

/** So little time that a run gets all of its machines. */
const HURRY = { targetMs: 1, isPartial: false }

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
    { farm: async () => farm.open({ ...HURRY, machines: 2, program: await readMachineProgram() }), blobs: farm.images }
  )

  expect(run.environment).toEqual(local.environment)
  expect(summarizeRun(run)).toMatchObject({ unchanged: 11, changed: 1, new: 0, failed: 0 })

  const edited = outcomeOf(run, "story-3/default")

  expect(edited).toMatchObject({ visual: { status: "changed", comparison: { status: "different" } } })
  expect(await farm.images.read(edited?.status === "captured" ? edited.visual.image : "")).not.toBeNull()
}, 60_000)

it("gives a story its source map and Storybook's own files, which no other machine has to load", async () => {
  const farm = await startLocalFarm()
  const project = await createProject()

  const build = await createFakeViteStorybook(
    {
      calm: `const texts = await Promise.all(["assets/app.js.map", "sb-manager/runtime.js", "missing.js.map"].map(async (file) => {
        const response = await fetch(file)
        return response.ok ? response.text() : response.status
      }))
      document.querySelector("#storybook-root").textContent = texts.join()`
    },
    { files: { "assets/app.js.map": "a map", "sb-manager/runtime.js": "a window" } }
  )

  const run = await project.run(build, {
    farm: async () => farm.open({ ...HURRY, machines: 1, program: await readMachineProgram() }),
    blobs: farm.images
  })

  await project.acceptEverything(run)

  // On the farm, it looks the same as here.
  const local = await project.run(build, { blobs: farm.images })

  expect(summarizeRun(run)).toMatchObject({ new: 1, failed: 0 })
  expect(summarizeRun(local)).toMatchObject({ unchanged: 1 })
}, 60_000)

it("captures what surely changed while another website hasn't answered yet", async () => {
  const picture = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40"/></svg>`
  const headers = { "access-control-allow-origin": "*", "cache-control": "no-store" }
  const captured = Promise.withResolvers<void>()
  let isAskedAgain = false

  const host = await startHost(async ({ url }) => {
    if (url === "/captured") {
      captured.resolve()
    } else if (isAskedAgain) {
      await captured.promise
    }

    return { headers: { ...headers, "content-type": "image/svg+xml" }, body: picture }
  })

  const farm = await startLocalFarm()
  const project = await createProject()
  const program = await readMachineProgram()

  const createBuild = (busy: string) =>
    createFakeViteStorybook({
      busy: `await fetch("${host}captured"); root.innerHTML = "<h1>${busy}</h1>"`,
      calm: `root.innerHTML = "<h1>Calm</h1>"`,
      online: `const image = Object.assign(new Image(), { alt: "", crossOrigin: "anonymous", src: "${host}logo.svg" })
        root.append(image)
        await image.decode()`
    })

  const openFarm = async (isPartial: boolean) => ({
    farm: async () => farm.open({ ...HURRY, isPartial, machines: 1, program }),
    blobs: farm.images
  })

  const { run, captures } = await project.runInFull(await createBuild("Busy"), await openFarm(false))
  await project.acceptEverything(run)
  isAskedAgain = true
  const totals: number[] = []

  const later = await project.run(await createBuild("Busier"), {
    ...(await openFarm(true)),
    onlyChangedSince: captures,
    onStart: ({ total }) => totals.push(total)
  })

  // Only the changed story opens the way for the website's answer. After 5 seconds without one, two would be captured.
  expect(totals).toEqual([1])
  expect(summarizeRun(later)).toMatchObject({ notCaptured: 2, unchanged: 2, changed: 1 })
}, 60_000)

it("finishes the run when a machine stops with work in its hands", async () => {
  const farm = await startLocalFarm({ losesMachine: true })
  const project = await createProject()

  const run = await project.run(
    { calm: `root.innerHTML = "<h1>Calm</h1>"`, busy: `root.innerHTML = "<h1>Busy</h1>"` },
    { farm: async () => farm.open({ ...HURRY, machines: 2, program: await readMachineProgram() }), blobs: farm.images }
  )

  expect(summarizeRun(run)).toMatchObject({ new: 2, failed: 0 })
}, 60_000)

it("tries a story again with a single page when the browser failed with several, which can be too much for its memory", async () => {
  let attempts = 0

  const server = createServer((_request, response) => {
    attempts += 1
    response.writeHead(204, { "access-control-allow-origin": "*" }).end()
  })

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  onTestFinished(() => void server.close())
  const address = server.address()
  const port = address && !isString(address) ? address.port : 0
  const farm = await startLocalFarm({ processors: 4 })
  const project = await createProject()

  const run = await project.run(
    {
      calm: `root.innerHTML = "<h1>Calm</h1>"`,
      fails: `await fetch("http://127.0.0.1:${port}"); location.href = "about:blank"; await pause(60_000)`
    },
    { farm: async () => farm.open({ ...HURRY, machines: 1, program: await readMachineProgram() }), blobs: farm.images }
  )

  expect(summarizeRun(run)).toMatchObject({ new: 1, failed: 1 })
  // Each try is two attempts, because a new page replaces a broken one.
  expect(attempts).toBe(4)
}, 60_000)

it("captures the current Storybook on successive runs", async () => {
  const farm = await startLocalFarm()
  const project = await createProject()
  const program = await readMachineProgram()
  const stories = { calm: `root.innerHTML = "<h1>Calm</h1>"`, busy: `root.innerHTML = "<h1>Busy</h1>"` }

  const runOnFarm = async (scripts: Record<string, string>) =>
    project.run(scripts, { farm: async () => farm.open({ ...HURRY, machines: 1, program }), blobs: farm.images })

  await project.acceptEverything(await runOnFarm(stories))
  const run = await runOnFarm({ ...stories, busy: `root.innerHTML = "<h1>Busier</h1>"` })

  expect(outcomeOf(run, "calm/default")).toMatchObject({ visual: { status: "unchanged" } })
  expect(outcomeOf(run, "busy/default")).toMatchObject({ visual: { status: "changed" } })
}, 60_000)

it("compares with the runner's approved image inside the farm process and returns the changed PNG", async () => {
  const project = await createProject()
  const initial = await project.run({ button: 'root.innerHTML="<h1>Before</h1>"' })
  await project.acceptEverything(initial)

  const run = await project.run(
    { button: 'root.innerHTML="<h1>After</h1>"' },
    {
      farm: async () =>
        coordinateMachine(
          { ...HURRY, machines: 1, program: await readMachineProgram() },
          project.blobs,
          (address, program) => {
            const child = launchTestMachine(address, program)

            return {
              child,
              stop: async () => {
                child.kill()
              }
            }
          }
        )
    }
  )

  expect(summarizeRun(run)).toMatchObject({ changed: 1, failed: 0 })
  const outcome = outcomeOf(run, "button/default")
  expect(outcome).toMatchObject({ visual: { status: "changed", comparison: { status: "different" } } })
  expect(await project.blobs.read(outcome?.status === "captured" ? outcome.visual.image : "")).not.toBeNull()
})
