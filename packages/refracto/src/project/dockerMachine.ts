import { spawn } from "node:child_process"
import { randomUUID } from "node:crypto"
import { fileURLToPath } from "node:url"
import type { BlobStore } from "../contracts/blobStore.ts"
import type { FarmRequest, FarmSession } from "../contracts/captureFarm.ts"
import { coordinateMachine } from "../farm/githubMachine.ts"
import { runCommand } from "./processes.ts"

async function prepareImage() {
  const pinned = process.env.REFRACTO_FARM_IMAGE

  if (pinned) {
    if (!/^[a-z0-9][a-z0-9./_:-]*@sha256:[a-f0-9]{64}$/.test(pinned)) {
      throw new Error("Use a farm image pinned by its SHA-256 digest.")
    }

    return pinned
  }

  const { code, output } = await runCommand("refracto-container", ["fetch"], process.cwd())

  if (code !== 0) {
    throw new Error("Couldn’t prepare the capture image. " + output)
  }

  const base = output.trim().split("\n").at(-1)!.trim()

  const recipe = fileURLToPath(
    new URL(
      import.meta.url.endsWith(".ts") ? "../../../refracto-cloudflare/farm-image/Dockerfile" : "../farm/Dockerfile",
      import.meta.url
    )
  )

  const name = "refracto-farm:" + randomUUID()

  const built = await runCommand(
    "docker",
    [
      "build",
      "--file",
      recipe,
      "--build-arg",
      "CAPTURE_IMAGE=" + base,
      "--tag",
      name,
      fileURLToPath(new URL("../farm/", import.meta.url))
    ],
    process.cwd()
  )

  if (built.code !== 0) {
    throw new Error("Couldn’t build the farm image. " + built.output.slice(-1500))
  }

  return name
}

/** Only the loopback machine protocol crosses the Docker boundary. No repository, keys or Docker socket are mounted. */
export async function openGithubMachine(request: FarmRequest, blobs: BlobStore): Promise<FarmSession> {
  const image = await prepareImage()

  return coordinateMachine(request, blobs, (address, program) => {
    const name = "refracto-" + randomUUID()

    const child = spawn(
      "docker",
      [
        "run",
        "--rm",
        "--network",
        "host",
        "--name",
        name,
        "--env",
        "REFRACTO_FARM=" + address,
        "--env",
        "REFRACTO_PROGRAM=" + program,
        image
      ],
      { stdio: "inherit" }
    )

    return {
      child,
      stop: async () => {
        await runCommand("docker", ["rm", "-f", name], process.cwd())
      }
    }
  })
}
