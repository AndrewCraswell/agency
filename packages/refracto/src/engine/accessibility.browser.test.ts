import { readdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { describe, expect, it } from "vite-plus/test"
import type { RunRecord } from "../contracts/runRecord.ts"
import { createProject, outcomeOf } from "../fixtures/fakeProject.ts"
import { summarizeRun } from "./gate.ts"

describe("accessibility", () => {
  const faintText = `root.innerHTML = "<h1>Title</h1><p style='color: #ccc; background: #fff'>Faint</p>"`
  const moreFaintText = `${faintText}; root.innerHTML += "<p style='color: #ddd; background: #fff'>Fainter</p>"`

  it("fails on a new violation, passes once accepted, and fails again when more elements break the rule", async () => {
    const project = await createProject()
    const first = await project.run({ story: faintText })

    expect(outcomeOf(first, "story/default")).toMatchObject({
      accessibility: { status: "checked", reused: false, violations: [{ rule: "color-contrast", isNew: true }] }
    })

    await project.acceptEverything(first)
    const second = await project.run({ story: faintText })

    expect(summarizeRun(second).passed).toBe(true)
    expect(outcomeOf(second, "story/default")).toMatchObject({
      accessibility: { status: "checked", reused: true, violations: [{ rule: "color-contrast", isNew: false }] }
    })
    expect(outcomeOf(await project.run({ story: moreFaintText }), "story/default")).toMatchObject({
      accessibility: { reused: false, violations: [{ rule: "color-contrast", isNew: true }] }
    })
  })

  it("follows the story's own accessibility settings", async () => {
    const project = await createProject()
    const withSettings = (settings: string) => `story.parameters.a11y = ${settings}; ${faintText}`

    const run = await project.run({
      off: withSettings(`{ test: "off" }`),
      disabled: withSettings(`{ disable: true }`),
      strict: withSettings(`{ test: "error" }`),
      excluded: withSettings(`{ context: { exclude: ["p"] } }`),
      scoped: withSettings(`{ context: "h1" }`),
      "rule-off": withSettings(`{ config: { rules: [{ id: "color-contrast", enabled: false }] } }`),
      "option-off": withSettings(`{ options: { rules: { "color-contrast": { enabled: false } } } }`)
    })

    const violationsOf = (id: string) => {
      const outcome = outcomeOf(run, `${id}/default`)

      return outcome?.status === "captured" && outcome.accessibility.status === "checked"
        ? outcome.accessibility.violations.map(({ rule }) => rule)
        : outcome
    }

    expect(violationsOf("off")).toMatchObject({ accessibility: { status: "off" } })
    expect(violationsOf("disabled")).toMatchObject({ accessibility: { status: "off" } })
    expect(outcomeOf(run, "strict/default")).toMatchObject({ accessibility: { strict: true } })
    expect(violationsOf("strict")).toEqual(["color-contrast"])
    expect([
      violationsOf("excluded"),
      violationsOf("scoped"),
      violationsOf("rule-off"),
      violationsOf("option-off")
    ]).toEqual([[], [], [], []])
  })

  it("checks a page again when a script can't read all of it", async () => {
    const project = await createProject()
    const stories = { story: `root.innerHTML = "<h1>Title</h1><iframe title='Inner' srcdoc='<p>Inner</p>'></iframe>"` }
    await project.run(stories)

    expect(outcomeOf(await project.run(stories), "story/default")).toMatchObject({
      accessibility: { reused: false, passes: { "empty-heading": 1, "frame-title": 1 } }
    })
  })

  describe("the rules that a story passes", () => {
    const accessibilityOf = (run: RunRecord, id: string) => {
      const outcome = outcomeOf(run, `${id}/default`)

      return outcome?.status === "captured" ? outcome.accessibility : undefined
    }

    it("counts the elements of each rule that nothing breaks", async () => {
      const project = await createProject()

      const run = await project.run({
        story: `${faintText}; root.innerHTML += "<button>One</button><button>Two</button>"`,
        reporter: `story.parameters.a11y = { options: { reporter: "no-passes" } }; root.innerHTML = "<h1>Title</h1>"`
      })

      const accessibility = accessibilityOf(run, "story")

      expect(accessibility).toMatchObject({
        violations: [{ rule: "color-contrast" }],
        passes: { "button-name": 2, "empty-heading": 1 }
      })
      expect(accessibility).not.toHaveProperty("passes.color-contrast")
      expect(accessibilityOf(run, "reporter")).toMatchObject({ passes: { "color-contrast": 1, "empty-heading": 1 } })
      expect(run.passedRules).toMatchObject({
        "button-name": {
          help: "Buttons must have discernible text",
          tags: expect.arrayContaining(["wcag2a", "wcag412"])
        }
      })
    })

    it("reads them again from an earlier check, but not from one that didn't count them", async () => {
      const project = await createProject()
      const stories = { story: faintText }
      const first = accessibilityOf(await project.run(stories), "story")
      const second = accessibilityOf(await project.run(stories), "story")

      expect(second).toEqual({ ...first, reused: true })

      const saved = await readdir(project.accessibilityCacheDir, { recursive: true })

      for (const file of saved.filter((name) => name.endsWith(".json"))) {
        await writeFile(path.join(project.accessibilityCacheDir, file), "[]")
      }

      expect(accessibilityOf(await project.run(stories), "story")).toEqual(first)
    })

    it("leaves them out once nobody has to look at the story", async () => {
      const project = await createProject()
      const stories = { story: faintText }
      await project.acceptEverything(await project.run(stories))
      const run = await project.run(stories)

      expect(accessibilityOf(run, "story")).toMatchObject({ status: "checked", violations: [{ isNew: false }] })
      expect(JSON.stringify(run)).not.toContain("passes")
      expect(run.passedRules).toEqual({})
    })
  })
})
