import { spawn } from "node:child_process"

const OPENERS: Partial<Record<NodeJS.Platform, string>> = { darwin: "open", win32: "explorer.exe" }

/** Opens a file or web address in the program this computer uses for it. */
export function openExternally(target: string, onFailure: () => void): void {
  const child = spawn(OPENERS[process.platform] ?? "xdg-open", [target], { detached: true, stdio: "ignore" })
  child.once("error", onFailure)
  child.unref()
}
