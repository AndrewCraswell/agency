import { readFile } from "node:fs/promises"
import { drawIntro, INTRO_WIDTH } from "./screens/drawIntro.ts"

/** With 24 bits, a terminal shows every color of the logo. */
const FULL_COLOR_BITS = 24

type Terminal = Pick<NodeJS.WriteStream, "isTTY" | "columns" | "getColorDepth">

/** Opens the list of commands: with the logo where a terminal can show it, and otherwise with one line. */
export async function describeRefracto(terminal: Terminal): Promise<string> {
  // Only a terminal has columns and colors to ask about. A file or another program doesn't.
  if (!terminal.isTTY || terminal.columns < INTRO_WIDTH || terminal.getColorDepth() < FULL_COLOR_BITS) {
    return "Visual regression testing for Storybook"
  }

  return `\n${drawIntro(await readVersion())}\n`
}

/** Publishing changes the version after the build, so the build can't include it. */
export async function readVersion(): Promise<string> {
  const { version }: { version: string } = JSON.parse(
    await readFile(new URL("../package.json", import.meta.url), "utf8")
  )

  return version
}
