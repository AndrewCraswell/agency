import { spawn } from "node:child_process"
import path from "node:path"
import { setTimeout as wait } from "node:timers/promises"

/**
 * Everyone uses the image for Intel and AMD processors, also on a Mac with Apple silicon, which translates it. An image
 * for ARM would hold another build of the browser, and that isn't the same setup any more.
 */
const ONE_PLATFORM = ["--platform", "linux/amd64"]

/** A program that runs Linux containers. They all take the same commands. */
export interface ContainerTool {
  name: string
  command: string
  /** Added when it builds an image or starts a container. */
  platformArgs: readonly string[]
  /** Fails when the program is installed but its service isn't running. */
  readyCheck: readonly string[]
  /** Starts its own virtual machine when it is needed. On a busy computer, that can fail the first time. */
  startsItself?: boolean
  /** What to do when it no longer answers. */
  whenStuck?: string
}

const DOCKER: ContainerTool = {
  name: "Docker",
  command: "docker",
  platformArgs: ONE_PLATFORM,
  readyCheck: ["image", "ls", "--quiet"]
}

const PODMAN: ContainerTool = {
  name: "Podman",
  command: "podman",
  platformArgs: ONE_PLATFORM,
  readyCheck: ["image", "ls", "--quiet"]
}

/** Part of the Windows Subsystem for Linux since version 3, and not on the PATH. */
const WSL_CONTAINERS: ContainerTool = {
  name: "WSL",
  command: path.join(process.env.ProgramFiles ?? String.raw`C:\Program Files`, "WSL", "wslc.exe"),
  // It only runs images for the computer's own processor.
  platformArgs: [],
  readyCheck: ["image", "ls", "--quiet"],
  startsItself: true,
  // Version 3.0.5 can freeze while it shuts down its virtual machine: https://github.com/microsoft/WSL/issues/42463
  whenStuck:
    "Restart your computer. The README of `@better-apps/refracto-container` says how to keep this from happening."
}

const APPLE_CONTAINERS: ContainerTool = {
  name: "Apple's container tool",
  command: "container",
  platformArgs: ONE_PLATFORM,
  readyCheck: ["image", "ls", "--quiet"]
}

/** What to look for on each system: the tool that comes with it first, because it needs no other program to run. */
const TOOLS: Partial<Record<NodeJS.Platform, readonly ContainerTool[]>> = {
  darwin: [APPLE_CONTAINERS, DOCKER, PODMAN],
  linux: [DOCKER, PODMAN],
  win32: [WSL_CONTAINERS, DOCKER, PODMAN]
}

const INSTALL_HINTS: Partial<Record<NodeJS.Platform, string>> = {
  darwin: "Install Apple's container tool from https://github.com/apple/container, or start Docker or Podman.",
  linux: "Install Docker or Podman, or start its service.",
  win32: "Run `wsl --update` to get version 3 or later of WSL, or start Docker or Podman."
}

export interface CommandResult {
  /** Null when the program was stopped because it took too long. */
  code: number | null
  output: string
}

export type RunTool = (command: string, args: readonly string[]) => Promise<CommandResult>

const READY_LIMIT_MS = 60_000
const RETRY_AFTER_MS = 1000

/** Finds a program on this computer that can run containers. Which one it is makes no difference to the pictures. */
export async function findContainerTool(
  run: RunTool = (command, args) => runTool(command, args, { limitMs: READY_LIMIT_MS }),
  platform: NodeJS.Platform = process.platform
): Promise<ContainerTool> {
  const problems: string[] = []

  for (const tool of TOOLS[platform] ?? []) {
    const result = await checkTool(tool, run)

    if (result?.code === 0) {
      return tool
    }

    if (result) {
      problems.push(
        result.code === null
          ? `${tool.name} is installed but doesn't answer. ${tool.whenStuck ?? "Restart it, then try again."}`
          : `${tool.name} is installed but isn't ready: ${result.output.trim().split("\n")[0]}`
      )
    }
  }

  // Using this computer's own browser instead would save pictures that nobody else's computer can match.
  throw new Error(
    [
      "This project takes its screenshots in a container, and nothing on this computer can run one now.",
      ...problems,
      INSTALL_HINTS[platform] ?? "Install Docker or Podman."
    ].join("\n")
  )
}

/** Returns null when the tool isn't installed. */
async function checkTool(
  { command, readyCheck, startsItself }: ContainerTool,
  run: RunTool
): Promise<CommandResult | null> {
  const giveUpAt = performance.now() + READY_LIMIT_MS

  for (;;) {
    const result = await run(command, readyCheck).catch(() => null)

    // One that didn't answer has already had all this time.
    const isFinal = result === null || result.code === 0 || result.code === null

    if (isFinal || !startsItself || performance.now() + RETRY_AFTER_MS > giveUpAt) {
      return result
    }

    await wait(RETRY_AFTER_MS)
  }
}

/** Runs a command to its end, or stops it after the limit. Rejects only when the program couldn't start. */
export function runTool(
  command: string,
  args: readonly string[],
  options: { limitMs?: number; onOutput?: (text: string) => void } = {}
): Promise<CommandResult> {
  const { limitMs, onOutput } = options
  const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"], windowsHide: true, timeout: limitMs })
  const chunks: string[] = []

  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding("utf8").on("data", (text: string) => {
      chunks.push(text)
      onOutput?.(text)
    })
  }

  return new Promise((resolve, reject) => {
    child.once("error", (error) => reject(new Error(`\`${command}\` couldn't start.`, { cause: error })))
    child.once("close", (code) => resolve({ code, output: chunks.join("") }))
  })
}
