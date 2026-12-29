import { spawn, type ChildProcess, type SpawnOptions } from "node:child_process"
import { CommandError } from "@better-apps/refracto/commandError"

const OPENERS: Partial<Record<NodeJS.Platform, string>> = { darwin: "open", win32: "explorer.exe" }

/** Starts a program. Tests replace it. */
export type StartProgram = (
  command: string,
  args: readonly string[],
  options: SpawnOptions
) => Pick<ChildProcess, "once" | "unref">

/** Opens a page in the browser. The address can come from a server, so it must never start a program or open a file. */
export function openAddress(address: string, onFailure: () => void, start: StartProgram = spawn): void {
  const url = URL.parse(address)

  if (url?.protocol !== "https:" && url?.protocol !== "http:") {
    throw new CommandError(
      "The dashboard sent something that isn't the address of a web page, so Refracto didn't open it.",
      {
        code: "failed"
      }
    )
  }

  // This also encodes quotation marks, which would end the address on Windows.
  open(url.href, onFailure, start)
}

/** Opens a file in the program this computer uses for it. */
export function openFile(file: string, onFailure: () => void, start: StartProgram = spawn): void {
  open(file, onFailure, start)
}

function open(target: string, onFailure: () => void, start: StartProgram): void {
  const isWindows = process.platform === "win32"

  const child = start(
    OPENERS[process.platform] ?? "xdg-open",
    // Without quotation marks, Windows opens the Documents folder for an address with a query.
    [isWindows ? `"${target}"` : target],
    { detached: true, stdio: "ignore", windowsVerbatimArguments: isWindows }
  )

  child.once("error", onFailure)
  child.unref()
}
