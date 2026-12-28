import type { TextOutput } from "./createLiveLines.ts"
import type { PictureFormat, Terminal, WindowSize } from "./terminal.ts"

const FULL_COLOR_BITS = 24
const FEWEST_COLOR_BITS = 4
const ANSWER_TIMEOUT_MS = 1500
const CTRL_C = "\u0003"

/** What a shell reports for a command that Ctrl+C stopped. */
const STOPPED_EXIT_CODE = 130
const DEFAULT_ROWS = 24
const DEFAULT_COLUMNS = 80

/** Short enough to read, although a file has room for everything. */
const FILE_SIZE = { columns: 100, rows: 40 }

/** Most terminals have characters about this large. It only matters for the sharpness of Sixel pictures. */
const DEFAULT_CHARACTER = { width: 10, height: 20 }

/**
 * Four questions: can you show Kitty pictures, what is your background, how large is a character, and what are you. Every
 * terminal answers the last one, so its answer says that no other answer is still coming.
 */
const QUESTIONS = "\u001B_Gi=31,s=1,v=1,a=q,t=d,f=24;AAAA\u001B\\\u001B]11;?\u001B\\\u001B[16t\u001B[c"

type Environment = Readonly<Record<string, string | undefined>>

/** What Node knows about the terminal it writes to. */
type TerminalOutput = TextOutput & Pick<NodeJS.WriteStream, "columns" | "getColorDepth" | "isTTY" | "rows">

export interface Answers {
  hasKitty: boolean
  hasSixel: boolean
  background: Terminal["background"]
  character: Terminal["character"]
}

const NO_ANSWERS: Answers = { hasKitty: false, hasSixel: false, background: null, character: DEFAULT_CHARACTER }

/** Finds out what the terminal can show. A file or another program gets text that needs no terminal. */
export async function readTerminal(output: TerminalOutput): Promise<Terminal> {
  const { env, platform } = process

  if (!output.isTTY) {
    return describeFile(env)
  }

  const colors = countColors(output.getColorDepth())
  const canAsk = colors === "full" && !env.CI && !isGitBash(env, platform)
  const answers = canAsk ? parseAnswers(await ask(process.stdin, output)) : NO_ANSWERS

  return {
    isInteractive: true,
    ...readSize(output),
    colors,
    hasSymbols: hasSymbols(env, platform),
    background: answers.background,
    pictures: colors === "full" && env.REFRACTO_PICTURES !== "off" ? chooseFormat(answers, env, platform) : null,
    character: answers.character
  }
}

/** Finds out how large the window is now. */
export function readSize(output: TerminalOutput): WindowSize {
  // Windows only tells Node about a new size while it reads keys. This makes Node look for itself.
  process.emit("SIGWINCH", "SIGWINCH")

  return { columns: output.columns || DEFAULT_COLUMNS, rows: output.rows || DEFAULT_ROWS }
}

/** Logs in CI aren't a terminal, but they show colors. */
function describeFile({ CI, FORCE_COLOR, NO_COLOR }: Environment): Terminal {
  const isLog = Boolean(CI || FORCE_COLOR)

  return {
    isInteractive: false,
    ...FILE_SIZE,
    colors: isLog && !NO_COLOR ? "basic" : "none",
    hasSymbols: isLog,
    background: null,
    pictures: null,
    character: DEFAULT_CHARACTER
  }
}

/** Reads what a terminal answered. */
export function parseAnswers(text: string): Answers {
  const features = /\[\?([\d;]*)c/.exec(text)?.[1]?.split(";") ?? []
  const size = /\[6;(\d+);(\d+)t/.exec(text)
  const background = /\]11;rgb:([\da-f]+)\/([\da-f]+)\/([\da-f]+)/i.exec(text)?.slice(1)
  const [width, height] = [Number(size?.[2]), Number(size?.[1])]

  return {
    hasKitty: text.includes("\u001B_Gi=31;OK"),
    hasSixel: features.includes("4"),
    background: background ? findBackground(background) : null,
    character: width > 0 && height > 0 ? { width, height } : DEFAULT_CHARACTER
  }
}

export function chooseFormat({ hasKitty, hasSixel }: Answers, env: Environment, platform: string): PictureFormat {
  if (hasKitty) {
    return "kitty"
  }

  // VS Code says that it has Sixel even when its pictures are turned off, and then draws nothing.
  if (env.TERM_PROGRAM === "vscode" || isGitBash(env, platform)) {
    return "blocks"
  }

  return hasSixel ? "sixel" : "blocks"
}

/** Windows moves the text of Git Bash's own window but not its pictures, and answers come so late that they show up as text. */
function isGitBash({ TERM_PROGRAM }: Environment, platform: string): boolean {
  return platform === "win32" && TERM_PROGRAM === "mintty"
}

/** Only the console of Linux and the old one of Windows have no signs for this. */
export function hasSymbols({ TERM, TERM_PROGRAM, WT_SESSION }: Environment, platform: string): boolean {
  return platform === "win32" ? Boolean(WT_SESSION || TERM_PROGRAM || TERM?.startsWith("xterm")) : TERM !== "linux"
}

function countColors(bits: number): Terminal["colors"] {
  if (bits >= FULL_COLOR_BITS) {
    return "full"
  }

  return bits >= FEWEST_COLOR_BITS ? "basic" : "none"
}

/** A terminal can give each part of a color any number of digits. */
function findBackground(parts: readonly string[]): "dark" | "light" {
  const [red = 0, green = 0, blue = 0] = parts.map((part) => Number.parseInt(part, 16) / (16 ** part.length - 1))

  return red * 0.299 + green * 0.587 + blue * 0.114 > 0.5 ? "light" : "dark"
}

async function ask(input: NodeJS.ReadStream, output: TextOutput): Promise<string> {
  if (!input.isTTY) {
    return ""
  }

  const { promise, resolve } = Promise.withResolvers<void>()
  let answer = ""

  const read = (data: Buffer) => {
    answer += data.toString("latin1")

    if (/\[\?[\d;]*c/.test(answer) || answer.includes(CTRL_C)) {
      resolve()
    }
  }

  const timeout = setTimeout(resolve, ANSWER_TIMEOUT_MS)
  // Otherwise the terminal shows the answers, and holds them back until someone presses Enter.
  input.setRawMode(true)
  input.on("data", read)
  output.write(QUESTIONS)

  try {
    await promise
  } finally {
    clearTimeout(timeout)
    input.off("data", read)
    input.setRawMode(false)
    input.pause()
  }

  if (answer.includes(CTRL_C)) {
    // While it was asked, the terminal passed the key on instead of stopping the command.
    process.exit(STOPPED_EXIT_CODE)
  }

  return answer
}
