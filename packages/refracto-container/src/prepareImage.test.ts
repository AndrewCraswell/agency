import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test"
import { captureImageName } from "./captureImage.ts"
import type { ContainerTool } from "./containerTools.ts"
import { prepareImage } from "./prepareImage.ts"

const TOOL: ContainerTool = { name: "Docker", command: "docker", platformArgs: [], readyCheck: [] }
const ADDRESS = "registry.example/refracto-capture-linux@sha256:abc"
const ownName = await captureImageName()

beforeEach(() => void vi.spyOn(console, "warn").mockReturnValue(undefined))

afterEach(() => void vi.restoreAllMocks())

/** Acts like a computer that has these images, and records which images were downloaded or built. */
function createComputer({ has = [], isOffline = false }: { has?: string[]; isOffline?: boolean }) {
  const images = new Set(has)
  const work: string[] = []

  return {
    work,
    run: async (_command: string, args: readonly string[]) => {
      if (args[1] === "inspect") {
        return { code: images.has(args[2]!) ? 0 : 1, output: "" }
      }

      work.push(args[0] === "build" ? "build" : "download")

      return { code: args[0] !== "build" && isOffline ? 1 : 0, output: "" }
    }
  }
}

it.each([
  ["uses the image that this computer built", { has: [ownName] }, ownName, []],
  ["uses the image that this computer downloaded", { has: [ADDRESS] }, ADDRESS, []],
  ["downloads the image when there is none", {}, ADDRESS, ["download"]],
  ["builds the image when it can't be downloaded", { isOffline: true }, ownName, ["download", "build"]]
])("%s", async (_name, setup, expected, work) => {
  const computer = createComputer(setup)
  const published = { builtFrom: ownName, address: ADDRESS }

  expect(await prepareImage(TOOL, { published, run: computer.run })).toBe(expected)
  expect(computer.work).toEqual(work)
})

it.each([
  ["nobody published one", null],
  ["the published one was made from other files", { builtFrom: "refracto-capture-linux:old", address: ADDRESS }]
])("builds the image when %s", async (_name, published) => {
  const computer = createComputer({ has: [ADDRESS] })

  expect(await prepareImage(TOOL, { published, run: computer.run })).toBe(ownName)
  expect(computer.work).toEqual(["build"])
})
