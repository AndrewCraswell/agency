import { spawn } from "node:child_process"
import type { PackageManager } from "../contracts/packageManager.ts"
import type { RunBinary } from "../contracts/storybookBuilder.ts"

const OUTPUT_LIMIT = 8000

/** Runs one of the project's binaries, and shows what it printed only if it fails. */
export function createRunBinary(packageManager: PackageManager, projectDir: string): RunBinary {
  return async (binary, args) => {
    const { command, args: commandArgs } = packageManager.commandFor(binary, args)
    const { code, output } = await runCommand(command, commandArgs, projectDir)

    if (code !== 0) {
      throw new Error(`\`${[command, ...commandArgs].join(" ")}\` failed.\n${output.slice(-OUTPUT_LIMIT)}`)
    }
  }
}

export async function runCommand(
  command: string,
  args: readonly string[],
  cwd: string
): Promise<{ code: number | null; output: string }> {
  // On Windows, package managers are .cmd scripts, which only start through a shell.
  const child =
    process.platform === "win32"
      ? spawn([command, ...args].map(quoteForWindows).join(" "), { cwd, shell: true, windowsHide: true })
      : spawn(command, args, { cwd })
  const chunks: string[] = []
  child.stdout.on("data", (chunk: Buffer) => chunks.push(chunk.toString()))
  child.stderr.on("data", (chunk: Buffer) => chunks.push(chunk.toString()))

  return new Promise((resolve, reject) => {
    child.once("error", (error) => reject(new Error(`\`${command}\` couldn't start.`, { cause: error })))
    child.once("close", (code) => resolve({ code, output: chunks.join("") }))
  })
}

function quoteForWindows(text: string): string {
  if (/^[\w./:=@\\-]+$/.test(text)) {
    return text
  }

  if (/["%\r\n]/.test(text)) {
    throw new Error(
      `Refracto can't pass ${JSON.stringify(text)} to a Windows command. Remove quotes and percent signs.`
    )
  }

  return `"${text}"`
}

/** Reads the branch and commit that a run belongs to. */
export async function readGitDetails(projectDir: string): Promise<{ branch: string; commit: string }> {
  const read = async (...args: string[]) => {
    const { code, output } = await runCommand("git", args, projectDir)

    return code === 0 ? output.trim() : ""
  }
  const [branch, commit] = await Promise.all([read("branch", "--show-current"), read("rev-parse", "HEAD")])

  return { branch: branch || "unknown", commit: commit || "unknown" }
}
