import { expect, it } from "vite-plus/test"
import type { Box } from "../contracts/runRecord.ts"
import { createProject } from "../fixtures/fakeProject.ts"

it("finds the part of the page that a story draws on", async () => {
  const project = await createProject()
  const place = (style: string, content = "") => `<div style='position: absolute; ${style}'>${content}</div>`
  const show = (html: string) => `root.innerHTML = ${JSON.stringify(html)}`

  const { results } = await project.run({
    // The wrapper covers the whole page in its own color, as theme providers do.
    wrapped: show(
      `<div style='background: rgb(41, 41, 41); position: absolute; inset: 0'>${place("left: 100px; top: 50px; width: 80px; height: 30px; background: red")}</div>`
    ),
    // Only the box with a border counts. The others are empty, invisible, or cut off.
    mixed: show(
      [
        place("left: 0; top: 0; width: 900px; height: 700px"),
        place("left: 0; top: 0; width: 900px; height: 700px; background: red; visibility: hidden"),
        place("left: 0; top: 0; width: 1px; height: 1px; overflow: hidden", "Only for screen readers"),
        place("left: 200px; top: 300px; width: 118px; height: 38px; border: 1px solid; overflow: hidden")
      ].join("")
    ),
    portal: `document.body.insertAdjacentHTML("beforeend", ${JSON.stringify(place("left: 10px; top: 20px; width: 30px; height: 40px; background: blue"))})`,
    tall: show(place("left: 0; top: 2000px; width: 50px; height: 50px; background: green")),
    empty: ""
  })

  const content = Object.fromEntries(
    results.map(({ storyId, outcome }): [string, Box | null] => [
      storyId,
      outcome.status === "captured" ? outcome.content : null
    ])
  )

  expect(content).toEqual({
    wrapped: [100, 50, 80, 30],
    mixed: [200, 300, 120, 40],
    portal: [10, 20, 30, 40],
    tall: [0, 2000, 50, 50],
    empty: null
  })
})
