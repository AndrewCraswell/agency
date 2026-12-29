import { ChecksFileError, DEFAULT_CHECKS, type Checks } from "@better-apps/refracto/checks"
import type { ProjectChecks } from "@better-apps/refracto/review/model"
import { expect, it } from "vite-plus/test"
import { prepareProject } from "./fixtures/dashboard.ts"
import { createOrganization } from "./fixtures/organization.ts"
import { changeSettings, showSettings } from "./settings.ts"

const PULL_REQUEST = { title: "Change the Refracto settings of Shop", number: 9, url: "https://github.com/contoso/9" }

/** A project whose settings are in memory, behind the addresses and the checks of the real server. */
async function prepare() {
  const { dashboard, keys, readOutput, clearOutput } = await prepareProject()
  const checks: ProjectChecks = { settings: DEFAULT_CHECKS, repository: "contoso/shop", proposal: null, refusal: null }
  const opened: Checks[] = []

  dashboard.source = {
    ...createOrganization().source,
    loadChecks: async () => checks,
    async openChecksPullRequest(settings) {
      opened.push(settings)
      checks.proposal = { settings, pullRequest: PULL_REQUEST }

      return { kind: "opened", pullRequest: PULL_REQUEST }
    }
  }

  const read = async (command: () => Promise<void>) => {
    clearOutput()
    await command()

    const text = readOutput()

    return text.startsWith("{") ? text : text.replaceAll(/ {2,}/g, " | ")
  }

  return { checks, dashboard, keys, opened, read }
}

it("shows the settings, and what an open pull request changes", async () => {
  const { checks, keys, read } = await prepare()

  const text = await read(() => showSettings({}, keys))

  expect(text).toContain("Ignore changes smaller than | Ignore nothing")
  expect(text).toContain("Call a story flaky after | Never")
  expect(text).toContain("Block new accessibility issues | On")
  expect(text).not.toContain("is merged")

  checks.proposal = { settings: { ...DEFAULT_CHECKS, flakyAfterRuns: 3 }, pullRequest: PULL_REQUEST }
  const [, proposed = ""] = (await read(() => showSettings({}, keys))).split("Once #9 is merged")

  expect(proposed).toContain("Call a story flaky after | 3 of 50 runs")
  expect(proposed).toContain(PULL_REQUEST.url)
  expect(proposed).not.toContain("Ignore changes")

  expect(JSON.parse(await read(() => showSettings({ json: true }, keys)))).toEqual({
    project: { id: "shop", name: "Shop" },
    settings: DEFAULT_CHECKS,
    proposal: { settings: { ...DEFAULT_CHECKS, flakyAfterRuns: 3 }, pullRequest: { number: 9, url: PULL_REQUEST.url } },
    canChange: true
  })
})

it("changes only what someone names, and keeps what the open pull request already changes", async () => {
  const { keys, opened, read } = await prepare()

  const first = await read(() => changeSettings({ ignoreBelowPercent: 0.1 }, {}, keys))

  expect(first).toContain("Opened a pull request with the settings")
  expect(first).toContain("Ignore changes smaller than | 0.1%")

  const second = await read(() => changeSettings({ flakyAfterRuns: 3, blocksNewIssues: false }, {}, keys))

  expect(second).toContain("Updated the pull request with the settings")
  expect(opened).toEqual([
    { ...DEFAULT_CHECKS, ignoreBelowPercent: 0.1 },
    { ignoreBelowPercent: 0.1, flakyAfterRuns: 3, blocksNewIssues: false }
  ])
})

it("opens no pull request when nothing changes", async () => {
  const { keys, opened, read } = await prepare()

  expect(await read(() => changeSettings({ flakyAfterRuns: null }, {}, keys))).toContain("Nothing to change")
  expect(JSON.parse(await read(() => changeSettings({ blocksNewIssues: true }, { json: true }, keys)))).toEqual({
    project: { id: "shop", name: "Shop" },
    settings: DEFAULT_CHECKS,
    pullRequest: null
  })
  await expect(changeSettings({}, {}, keys)).rejects.toMatchObject({ code: "valueNeeded" })
  expect(opened).toEqual([])
})

it("says why someone can't change the settings", async () => {
  const { checks, dashboard, keys, opened, read } = await prepare()
  checks.refusal = "You can look at this project, but not change its settings."

  expect(await read(() => showSettings({}, keys))).not.toContain("refracto settings set")
  await expect(changeSettings({ blocksNewIssues: false }, {}, keys)).rejects.toMatchObject({
    code: "notAllowed",
    message: checks.refusal
  })
  expect(opened).toEqual([])

  dashboard.source = {
    ...createOrganization().source,
    loadChecks: async () => {
      throw new ChecksFileError(".refracto/settings.json", new Error("Not JSON"))
    }
  }
  await expect(showSettings({}, keys)).rejects.toMatchObject({ code: "settingsUnreadable" })
})
