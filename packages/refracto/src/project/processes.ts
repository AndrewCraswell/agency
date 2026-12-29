import { spawn } from "node:child_process"
import { readCommitTitle } from "../commitTitle.ts"
import type { Author } from "../contracts/runRecord.ts"

const OUTPUT_LIMIT = 8000

/** Runs a command, and shows what it printed only if it fails. */
export async function runOrFail(command: string, args: readonly string[], cwd: string): Promise<void> {
  const { code, output } = await runCommand(command, args, cwd)

  if (code !== 0) {
    throw new Error(`\`${[command, ...args].join(" ")}\` failed.\n${output.slice(-OUTPUT_LIMIT)}`)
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

export interface GitDetails {
  branch: string
  commit: string
  /** What the commit is about, or the title of the pull request that it merges. */
  title: string | null
  author: Author | null
}

/**
 * Reads the branch and commit that a run belongs to. Starting git is slow, so this uses as few commands as it can. A CI
 * service that already knows them passes them in, and git adds the rest.
 */
export async function readGitDetails(
  projectDir: string,
  known?: { branch: string; commit: string }
): Promise<GitDetails> {
  const [branch, commit] = await Promise.all([
    known?.branch ?? readGit(projectDir, "branch", "--show-current"),
    readGit(projectDir, "rev-list", "--max-count=1", "--header", known?.commit ?? "HEAD")
  ])

  return { branch: branch || "unknown", ...parseCommit(commit), ...known }
}

/** The project's folder in its repository, or an empty text when it is the whole repository. */
export function readProjectFolder(projectDir: string): Promise<string> {
  return readGit(projectDir, "rev-parse", "--show-prefix")
}

/** Reads the name and email that git puts on this person's commits. */
export async function readGitUser(projectDir: string): Promise<Author | null> {
  const [name, email] = await Promise.all([
    readGit(projectDir, "config", "user.name"),
    readGit(projectDir, "config", "user.email")
  ])

  return name ? { name, email } : null
}

/** Reads what `git rev-list --header` prints: the commit's ID, its headers, an empty line, the message and a zero byte. */
export function parseCommit(details: string): Omit<GitDetails, "branch"> {
  const [headers = "", ...message] = details.replace("\0", "").split("\n\n")
  const author = /^author (?<name>.*) <(?<email>.*)>/m.exec(headers)?.groups

  return {
    commit: headers.split("\n")[0] || "unknown",
    title: readCommitTitle(message.join("\n\n")),
    author: author?.name ? { name: author.name, email: author.email ?? "" } : null
  }
}

async function readGit(projectDir: string, ...args: string[]): Promise<string> {
  const { code, output } = await runCommand("git", args, projectDir)

  return code === 0 ? output.trim() : ""
}
