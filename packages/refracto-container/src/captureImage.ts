import { createHash } from "node:crypto"
import { readdir, readFile } from "node:fs/promises"
import path from "node:path"
import { runTool, type ContainerTool } from "./containerTools.ts"

const IMAGE_DIR = path.join(import.meta.dirname, "..", "image")

/** The image's name on this computer. Any change to the files it is built from gives it another name. */
export async function captureImageName(): Promise<string> {
  const hash = createHash("sha256")

  for (const file of (await readdir(IMAGE_DIR)).toSorted()) {
    // Git may check text files out with Windows line endings, which the build ignores.
    const content = (await readFile(path.join(IMAGE_DIR, file), "utf8")).replaceAll("\r\n", "\n")
    hash.update(`${file}\n${content}\n`)
  }

  return `refracto-capture:${hash.digest("hex").slice(0, 16)}`
}

export async function hasImage(tool: ContainerTool, image: string): Promise<boolean> {
  const { code } = await runTool(tool.command, ["image", "inspect", image])

  return code === 0
}

/** Builds the image. The build itself fails if a single file differs from the image the baselines were made in. */
export async function buildImage(tool: ContainerTool, image: string, onOutput?: (text: string) => void): Promise<void> {
  const buildArgs = ["build", ...tool.platformArgs, "--tag", image, IMAGE_DIR]
  const { code, output } = await runTool(tool.command, buildArgs, { onOutput })

  if (code !== 0) {
    throw new Error(`${tool.name} couldn't build the image for screenshots.\n${output.slice(-4000)}`)
  }
}
