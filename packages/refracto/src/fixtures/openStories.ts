import { cp } from "node:fs/promises"
import { chromium } from "playwright"
import { onTestFinished } from "vite-plus/test"
import type { StabilizerSettings } from "../contracts/stabilizer.ts"
import { prepareStabilizers } from "../engine/pageStabilizers.ts"
import { CHROMIUM_LAUNCH_ARGS } from "../engine/renderingProfile.ts"
import { readSiteFile, serveSite } from "../engine/siteServer.ts"
import { createStepClock } from "../engine/stepTimes.ts"
import { openStoryPage } from "../engine/storyPage.ts"
import { createFakeStorybook } from "./fakeStorybook.ts"

/** Opens a page that can capture these stories one by one. They can use the files of a folder. */
export async function openStories(
  stories: Record<string, string>,
  {
    timeoutMs = 10_000,
    startMs,
    files,
    stabilizers = {}
  }: { timeoutMs?: number; startMs?: number; files?: URL; stabilizers?: StabilizerSettings } = {}
) {
  const build = await createFakeStorybook(stories, { startMs })

  if (files) {
    await cp(files, build, { recursive: true })
  }

  const site = await serveSite((file) => readSiteFile(build, file))
  const browser = await chromium.launch({ args: [...CHROMIUM_LAUNCH_ARGS] })
  onTestFinished(async () => {
    await browser.close()
    await site.close()
  }, 60_000)

  const { page, capture } = await openStoryPage({
    clock: createStepClock(),
    browser,
    siteUrl: site.url,
    stabilizers: prepareStabilizers(stabilizers),
    timeoutMs,
    onSiteFile: () => undefined,
    onExternalRequest: () => () => undefined,
    onUnreachableHost: () => undefined
  })

  return {
    page,
    capture: (id: string, { settle, width = 400 }: { settle?: boolean; width?: number } = {}) =>
      capture(
        { storyId: id, title: "Fake", name: id, mode: "default", key: `${id}/default`, file: null, hasTest: false },
        { viewport: { width, height: 300 } },
        { settle }
      )
  }
}
