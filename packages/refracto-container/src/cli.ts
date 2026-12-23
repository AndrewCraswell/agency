#!/usr/bin/env node
import { buildImage, captureImageName, hasImage } from "./captureImage.ts"
import { findContainerTool } from "./containerTools.ts"

const [command] = process.argv.slice(2)

if (command === "name") {
  // For CI, which keeps the image between runs under this name.
  process.stdout.write(`${await captureImageName()}\n`)
} else if (command === "build") {
  const tool = await findContainerTool()
  const image = await captureImageName()

  if (await hasImage(tool, image)) {
    process.stdout.write(`${tool.name} already has ${image}.\n`)
  } else {
    await buildImage(tool, image, (text) => process.stdout.write(text))
  }
} else {
  process.stderr.write("Use `refracto-container build` or `refracto-container name`.\n")
  process.exitCode = 1
}
