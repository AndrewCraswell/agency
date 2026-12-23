import { describe, expect, it } from "vitest"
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

    expect(outcomeOf(await project.run(stories), "story/default")).toMatchObject({ accessibility: { reused: false } })
  })
})
