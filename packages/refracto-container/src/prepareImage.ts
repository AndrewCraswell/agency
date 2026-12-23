import { buildImage, captureImageName, hasImage } from "./captureImage.ts"
import { runTool, type ContainerTool, type RunTool } from "./containerTools.ts"
import { findPublishedImage, type PublishedImage } from "./publishedImage.ts"

/**
 * Gets the image for screenshots onto this computer, and returns what the container tool calls it. Downloading takes
 * seconds and building takes minutes. Both give the same files, because the build checks every one of them.
 */
export async function prepareImage(
  tool: ContainerTool,
  { published, run = runTool }: { published?: PublishedImage | null; run?: RunTool } = {}
): Promise<string> {
  const ownName = await captureImageName()

  if (await hasImage(tool, ownName, run)) {
    return ownName
  }

  const address = findPublishedImage(ownName, published)?.address

  if (address && ((await hasImage(tool, address, run)) || (await downloadImage(tool, address, run)))) {
    return address
  }

  console.warn("Building the image for screenshots. This happens once, and takes a minute or two.")
  await buildImage(tool, ownName, run)

  return ownName
}

async function downloadImage(tool: ContainerTool, address: string, run: RunTool): Promise<boolean> {
  console.warn("Downloading the image for screenshots. This happens once.")
  const { code, output } = await run(tool.command, ["image", "pull", ...tool.platformArgs, address])

  if (code !== 0) {
    console.warn(`${tool.name} couldn't download it from ${address}.\n${output.trim().slice(-1000)}`)
  }

  return code === 0
}
