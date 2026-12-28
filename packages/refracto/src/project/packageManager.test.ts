import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { expect, it } from "vite-plus/test"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import { findPackageManager } from "./packageManager.ts"

async function createWorkspace(...files: string[]): Promise<string> {
  const root = await createTemporaryFolder()
  await mkdir(path.join(root, "apps", "shop"), { recursive: true })
  await Promise.all(files.map((file) => writeFile(path.join(root, file), "")))

  return path.join(root, "apps", "shop")
}

const show = ({ command, args }: { command: string; args: readonly string[] }) => [command, ...args].join(" ")

it.each([
  ["pnpm-lock.yaml", "pnpm run docs --quiet", "pnpm exec storybook build"],
  ["yarn.lock", "yarn run docs --quiet", "yarn exec storybook build"],
  ["bun.lock", "bun run docs --quiet", "bun x --no-install storybook build"],
  ["bun.lockb", "bun run docs --quiet", "bun x --no-install storybook build"],
  ["package-lock.json", "npm run docs -- --quiet", "npm exec --no -- storybook build"]
])("finds the package manager of %s above the project", async (lockfile, script, binary) => {
  const packageManager = await findPackageManager(await createWorkspace(lockfile))

  expect(show(packageManager.runScript("docs", ["--quiet"]))).toBe(script)
  expect(show(packageManager.runBinary("storybook", ["build"]))).toBe(binary)
})

it("takes the nearest lockfile", async () => {
  const project = await createWorkspace("pnpm-lock.yaml", "apps/shop/yarn.lock")

  expect((await findPackageManager(project)).runScript("docs", []).command).toBe("yarn")
})

it("takes npm for the lockfile that a project left behind only when there is no other", async () => {
  const project = await createWorkspace("package-lock.json", "pnpm-lock.yaml")

  expect((await findPackageManager(project)).runScript("docs", []).command).toBe("pnpm")
})
