#!/usr/bin/env node
import { publishStorybook } from "./publishStorybook.ts"
import { r2FromEnvironment } from "./r2.ts"

const [command, directory, project, runId] = process.argv.slice(2)

if (command !== "publish-storybook" || !directory || !project || !runId) {
  console.error("Usage: refracto-cloudflare publish-storybook <folder> <project> <run ID>")
  process.exit(2)
}

const count = await publishStorybook(r2FromEnvironment(process.env), { directory, project, runId })
process.stdout.write(`Saved the Storybook, which has ${count} files.\n`)
