import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { chromium, type Browser, type Locator, type Page } from "playwright"
import { build } from "vite"
import { afterAll, beforeAll, onTestFinished } from "vite-plus/test"
import { createDemoSource } from "../../../demo/createDemoSource.ts"
import { demoRunParts } from "../../../demo/demoRunParts.ts"
import { createDemoSignIn } from "../../../demo/demoSignIn.ts"
import { serveReview } from "../../review/server.ts"
import type { ReviewSource } from "../../review/source.ts"
import type { SignInAnswers } from "../../review/withoutSignIn.ts"

export interface OpenAppOptions {
  /** Replaces part of the demo project. */
  source?: Partial<ReviewSource>
  signIn?: SignInAnswers
  theme?: "dark" | "light"
  width?: number
  /**
   * Shows everything at 150%, as many people have it in Windows, and also the scrollbars that tests don't have otherwise.
   * Only a Chromium of its own draws thin lines as such a screen does.
   */
  isScaled?: boolean
}

const inPackage = (location: string) => fileURLToPath(new URL(`../../../${location}`, import.meta.url))

const launchScaled = (width: number) =>
  chromium.launch({
    ignoreDefaultArgs: ["--hide-scrollbars"],
    args: ["--force-device-scale-factor=1.5", `--window-size=${width},900`]
  })

/** Builds the app once for a test file, and opens it in Chromium with its own demo project for each test. */
export function prepareApp() {
  let appDir: string
  let browser: Browser

  beforeAll(async () => {
    appDir = await mkdtemp(path.join(tmpdir(), "refracto-app-"))
    await build({
      configFile: inPackage("vite.config.ts"),
      logLevel: "error",
      publicDir: inPackage("demo/public"),
      build: { outDir: appDir, emptyOutDir: true, chunkSizeWarningLimit: 5000 }
    })
    browser = await chromium.launch()
    // Building takes a few times longer on a busy computer.
  }, 180_000)

  afterAll(async () => {
    await browser?.close()
    await rm(appDir, { recursive: true, force: true })
    // Chromium can take a while to close on a busy computer.
  }, 60_000)

  return async function openApp(url: string, options: OpenAppOptions = {}) {
    const { theme = "light", width = 1440, isScaled = false, signIn = createDemoSignIn() } = options

    const source: ReviewSource = {
      ...createDemoSource(),
      ...(options.source?.loadRun && demoRunParts(options.source.loadRun)),
      ...options.source
    }

    const server = await serveReview({ source, signIn, appDir, port: 0 })
    const scaledBrowser = isScaled ? await launchScaled(width) : null

    const context = await (scaledBrowser ?? browser).newContext({
      viewport: scaledBrowser ? null : { width, height: 900 },
      reducedMotion: "reduce"
    })

    onTestFinished(async () => {
      await context.close()
      await scaledBrowser?.close()
      await server.close()
    })
    const preferences = JSON.stringify({ theme })
    // Only on the first page, so that later ones keep what the test chooses.
    await context.addInitScript((value) => {
      const key = "refracto-preferences"
      localStorage.setItem(key, localStorage.getItem(key) ?? value)
    }, preferences)
    // The hosted dashboard finds the project by its address. Here, every project is the same one.
    await context.route(/\/projects\/[^/]+\/api\//, (route) =>
      route.continue({
        url: route
          .request()
          .url()
          .replace(/\/projects\/[^/]+/, "")
      })
    )
    const page = await context.newPage()
    page.setDefaultTimeout(10_000)
    await page.goto(server.url + url)

    return { page, source, goTo: (next: string) => page.goto(server.url + next) }
  }
}

export const pathOf = (page: Page) => () => new URL(page.url()).pathname

export const isShown = (locator: Locator) => () => locator.isVisible()
