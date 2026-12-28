import { runCommand } from "@better-apps/refracto/project/processes"

/** A repository at the service that keeps it. */
export interface Remote {
  /** Such as `github.com`. Null when only this computer knows which service it means. */
  host: string | null
  /** Such as `contoso/shop`. */
  path: string
}

/** What `git remote -v` prints for each address that git reads from. */
const REMOTE = /^(\S+)\t(\S+) \(fetch\)/gm

/** The short form for SSH, such as `git@github.com:contoso/shop.git`. A single letter is a drive of Windows. */
const SHORT_ADDRESS = /^(?:[^@/:]+@)?([^@/:]{2,}):(?!\/\/)(.+)$/

/**
 * Lists the repositories that this folder's one is connected to. The one that it was cloned from comes first. In a fork, that
 * is the fork.
 */
export async function readRemotes(folder: string): Promise<readonly Remote[]> {
  const { code, output } = await runCommand("git", ["remote", "-v"], folder)

  if (code !== 0) {
    return []
  }

  const remotes = Array.from(output.matchAll(REMOTE), ([, name = "", address = ""]) => ({
    isFirst: name === "origin",
    address
  }))

  return [...remotes.filter(({ isFirst }) => isFirst), ...remotes.filter(({ isFirst }) => !isFirst)].flatMap(
    ({ address }) => parseRemote(address) ?? []
  )
}

/** Reads where a repository is. Leaves out names and passwords in the address. Returns null for a folder. */
export function parseRemote(address: string): Remote | null {
  const [, host, path] = SHORT_ADDRESS.exec(address) ?? []

  if (host !== undefined && path !== undefined) {
    return describeRemote(host, path)
  }

  const url = URL.canParse(address) ? new URL(address) : null

  return url?.hostname ? describeRemote(url.hostname, url.pathname) : null
}

function describeRemote(host: string, path: string): Remote {
  return {
    // A name without a dot is one that someone chose in their settings for SSH.
    host: host.includes(".") ? host.toLowerCase().replace(/^ssh\./, "") : null,
    path: path
      .replace(/^\/+/, "")
      .replace(/\/+$/, "")
      .replace(/\.git$/, "")
  }
}
