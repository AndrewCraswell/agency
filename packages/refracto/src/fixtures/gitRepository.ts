import { execFileSync } from "node:child_process"
import { vi } from "vite-plus/test"

const localVariables = execFileSync("git", ["rev-parse", "--local-env-vars"], { encoding: "utf8" }).trim().split(/\s+/)

/** A pre-push hook exports the parent repository's paths, which override the working directory even for git init. */
export function clearParentGitEnvironment() {
  for (const name of localVariables) {
    vi.stubEnv(name, undefined)
  }
}

export function initTestRepository(directory: string, { branch = "main", bare = false } = {}) {
  clearParentGitEnvironment()

  execFileSync("git", ["init", "--quiet", `--initial-branch=${branch}`, ...(bare ? ["--bare"] : [])], {
    cwd: directory
  })
}
