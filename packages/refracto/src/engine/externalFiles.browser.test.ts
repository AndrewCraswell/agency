import { expect, it } from "vite-plus/test"
import { createProject } from "../fixtures/fakeProject.ts"
import { createFakeViteStorybook } from "../fixtures/fakeStorybook.ts"
import { startHost } from "../fixtures/startHost.ts"
import { summarizeRun } from "./gate.ts"

const drawPicture = (color: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="${color}"/></svg>`

it("leaves out stories that share a picture from a website that chooses the file by what the browser accepts", async () => {
  let requests = 0

  const host = await startHost(({ headers }) => {
    requests += 1

    return {
      headers: { "content-type": "image/svg+xml", "cache-control": "max-age=3600", vary: "accept" },
      body: drawPicture(headers.accept?.startsWith("image/") ? "red" : "blue")
    }
  })

  const names = ["one", "two", "three", "four", "five", "six"]
  const project = await createProject()

  const build = await createFakeViteStorybook(
    Object.fromEntries(names.map((name) => [name, `root.innerHTML = "<img src='${host}logo.svg'>${name}"`]))
  )

  const { run, captures } = await project.runInFull(build)
  await project.acceptEverything(run)

  // The browser takes the picture from its cache for the other stories, and then reports only some of its headers.
  expect(requests).toBeLessThan(names.length)
  expect(summarizeRun(await project.run(build, { onlyChangedSince: captures }))).toMatchObject({ notCaptured: 6 })
})
