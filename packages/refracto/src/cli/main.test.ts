import { expect, it, vi } from "vitest"
import { createResult, createRun } from "../fixtures/results.ts"
import { createRunProject, newStory, upgradedRun } from "../fixtures/runProject.ts"

// Each command starts a new Node process, which takes seconds on a busy machine.
vi.setConfig({ testTimeout: 30_000 })

it("accepts images and violations separately", async () => {
  const project = await createRunProject(createRun([newStory("button"), newStory("card")]))
  const images = await project.refracto("accept", "button")

  expect(images.code).toBe(0)
  expect(images.output).toContain("Accepted 1 image.")
  expect(images.output).toContain("1 story has new accessibility violations")
  expect(await project.readBaselines()).toEqual({ "button/default": { image: "image-of-button", violations: {} } })

  await project.refracto("accept", "--violations", "button/default")

  expect(await project.readBaselines()).toEqual({
    "button/default": { image: "image-of-button", violations: { "color-contrast": 2 } }
  })
})

it("leaves out only the stories that look different when accepting everything after a browser upgrade", async () => {
  const run = upgradedRun()
  const changed = createResult({
    key: "changed/default",
    outcome: {
      status: "captured",
      visual: {
        status: "changed",
        image: "new",
        baseline: "old",
        comparison: { status: "unavailable" },
        unstable: false
      },
      accessibility: { status: "off" }
    }
  })
  const project = await createRunProject({
    ...run,
    results: [...run.results, newStory("added"), newStory("missing-image", { status: "unavailable" }), changed]
  })
  await project.saveBaselines({ "changed/default": changed.baseline! })
  const { output } = await project.refracto("accept", "--all")

  expect(output).toContain("Accepted 3 images.")
  expect(output).toContain("2 stories look different in the new environment.")
  expect(output).toContain("1 story couldn't be compared")
  expect(await project.readBaselines()).toMatchObject({
    "added/default": { image: "image-of-added" },
    "changed/default": { image: "new" },
    "same/default": { image: "image-of-same" }
  })
  expect(Object.keys((await project.readBaselines()) ?? {})).toHaveLength(3)
})

it.each([
  ["no story and no --all", ["accept"], "Name the stories"],
  ["a story that isn't in the run", ["reject", "typo"], "no story named typo"],
  ["an unknown option", ["run", "--fast"], "unknown option"],
  ["a worker count that isn't a number", ["run", "--workers", "many"], "whole number"],
  ["a review without a terminal", ["review"], "interactive terminal"]
])("exits with 2 for %s", async (_name, args, message) => {
  const project = await createRunProject(createRun([newStory("button")]))
  const { code, output } = await project.refracto(...args)

  expect(output).toContain(message)
  expect(code).toBe(2)
})

it("exits with 2 when there is no run to decide on, and with 0 for help", async () => {
  const project = await createRunProject()

  expect(await project.refracto("accept", "--all")).toMatchObject({ code: 2 })
  expect(await project.refracto("--help")).toMatchObject({ code: 0 })
})
