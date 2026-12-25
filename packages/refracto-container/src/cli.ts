#!/usr/bin/env node
import { buildImage, captureImageName, hasImage } from "./captureImage.ts"
import { findContainerTool, runTool } from "./containerTools.ts"
import { prepareImage } from "./prepareImage.ts"
import { findPublishedImage } from "./publishedImage.ts"

const COMMANDS = new Map(
  Object.entries({
    name: captureImageName,
    fetch: fetchImage,
    build,
    published
  } satisfies Record<string, () => Promise<string>>)
)

const [name = ""] = process.argv.slice(2)
const command = COMMANDS.get(name)

if (command) {
  try {
    process.stdout.write(`${await command()}\n`)
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
    process.exitCode = 1
  }
} else {
  process.stderr.write(
    [
      "Use one of these commands:",
      "  refracto-container fetch       get the image for screenshots, so that the first run doesn't have to",
      "  refracto-container build       build the image on this computer, even if it could be downloaded",
      "  refracto-container name        print the name that a built image gets",
      "  refracto-container published   print where this version's image can be downloaded, or fail if it can't",
      ""
    ].join("\n")
  )
  process.exitCode = 1
}

async function fetchImage(): Promise<string> {
  const tool = await findContainerTool()
  const image = await prepareImage(tool)
  // The first start of an image took up to 4 seconds on GitHub, and later ones 0.2. When it fails, the run itself says why.
  const args = ["run", ...tool.platformArgs, "--rm", "--entrypoint", "/usr/local/bin/node", image, "--version"]
  await runTool(tool.command, args, { limitMs: 30_000 })

  return image
}

async function published(): Promise<string> {
  const image = findPublishedImage(await captureImageName())

  if (!image) {
    throw new Error('No registry has the image that these files make. The workflow "Refracto image" publishes it.')
  }

  return image.address
}

async function build(): Promise<string> {
  const tool = await findContainerTool()
  const image = await captureImageName()

  if (!(await hasImage(tool, image))) {
    await buildImage(tool, image, (program, args) =>
      runTool(program, args, { onOutput: (text) => process.stderr.write(text) })
    )
  }

  return image
}
