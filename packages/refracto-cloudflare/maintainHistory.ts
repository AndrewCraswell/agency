import { githubHistory } from "@better-apps/refracto/adapters/github/history"
import { removePreview } from "@better-apps/refracto/adapters/previewRetention"
import { projectFiles } from "@better-apps/refracto/adapters/projectObjects"
import { baselineImages, pruneHistory } from "@better-apps/refracto/adapters/retention"
import { reviewPublisher } from "@better-apps/refracto/adapters/reviewPublisher"
import { RetentionPolicy } from "@better-apps/refracto/retentionPolicy"
import { findProjectId } from "@better-apps/refracto/reviewAddress"
import { r2FromEnvironment } from "./src/r2.ts"
import { pruneAssets } from "./src/storybookManifest.ts"
import { storybooksIn } from "./src/storybooksIn.ts"

const { GITHUB_REPOSITORY: repository, GITHUB_TOKEN: token, REFRACTO_CLI_ADDRESS: cli } = process.env

if (!repository || !token) {
  throw new Error("GitHub credentials are missing.")
}

const github = githubHistory({ repository, readToken: async () => token })
const organization = "betterapps"
const policy = RetentionPolicy.fromEnvironment(process.env)
const projects = new Map([["packages/refracto", "refracto"]])

if (cli) {
  const id = findProjectId(cli)

  if (!id || id === "refracto") {
    throw new Error("Invalid CLI project address.")
  }

  projects.set("packages/refracto-cli", id)
}

const bucket = r2FromEnvironment(process.env)

for (const [directory, project] of projects) {
  const objects = projectFiles(bucket, { organization, project })
  const { REFRACTO_PUBLISHER: address, REFRACTO_PUBLISH_KEY: key } = process.env

  if (address && key) {
    const publisher = reviewPublisher({ address, key, organization, project })
    const remove = objects.delete.bind(objects)
    objects.delete = async (keys) => {
      const hashes = keys.filter((k) => k.startsWith("images/")).map((k) => k.slice("images/".length, -4))

      if (hashes.length) {
        await publisher.retire(hashes)
      }

      await remove(keys.filter((k) => !k.startsWith("images/")))
    }
  } else if (process.env.REFRACTO_PRUNE === "true" && (await objects.has("farm-index"))) {
    throw new Error("Set REFRACTO_PUBLISHER and REFRACTO_PUBLISH_KEY before pruning indexed images.")
  }

  if (process.env.REFRACTO_PRUNE === "true" && (await github.isIdle())) {
    await pruneHistory(objects, {
      ...github,
      policy,
      now: Date.now(),
      baselines: await baselineImages(`${directory}/.refracto/baselines`),
      hasPreview: async (id) => storybooksIn(objects).has(id),
      removePreview: async (number, id) => removePreview(objects, number, id)
    })
    await pruneAssets(objects, () => github.isIdle())
  }
}
