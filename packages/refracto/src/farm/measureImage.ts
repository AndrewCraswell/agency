import { spawnSync } from "node:child_process"
import { rendererManifest } from "../adapters/manifests.ts"
import { buildMachineProgram } from "./buildMachineProgram.ts"

/** Run as part of deployment, after the registry assigns the digest. Never derive the identity from a PR. */
const image = process.argv[2]
const digest = image?.split("@")[1]

if (!image || !digest || !/^sha256:[a-f0-9]{64}$/.test(digest)) {
  throw new Error("Provide a farm image pinned by digest.")
}

const files = await buildMachineProgram({ probe: new URL("probeRenderer.ts", import.meta.url) })

const result = spawnSync(
  "docker",
  ["run", "--rm", "-i", "--network=none", "--entrypoint", "/usr/local/bin/node", image, "--input-type=module", "-"],
  { input: files["probe.mjs"]!, encoding: "utf8" }
)

if (result.status !== 0) {
  throw result.error ?? new Error(result.stderr)
}

process.stdout.write(JSON.stringify(rendererManifest.parse({ ...JSON.parse(result.stdout), digest })))
