import path from "node:path"
import { fileExists } from "../adapters/files.ts"

export interface Command {
  command: string
  args: readonly string[]
}

interface PackageManager {
  lockfiles: readonly string[]
  /** Runs a script from `package.json`, and passes the arguments on to it. */
  runScript(script: string, args: readonly string[]): Command
  /** Runs a program of an installed package, and never downloads one. */
  runBinary(binary: string, args: readonly string[]): Command
}

const PACKAGE_MANAGERS = {
  pnpm: {
    lockfiles: ["pnpm-lock.yaml"],
    runScript: (script, args) => ({ command: "pnpm", args: ["run", script, ...args] }),
    runBinary: (binary, args) => ({ command: "pnpm", args: ["exec", binary, ...args] })
  },
  yarn: {
    lockfiles: ["yarn.lock"],
    runScript: (script, args) => ({ command: "yarn", args: ["run", script, ...args] }),
    // `yarn run` would prefer a script named `storybook`, which most projects have for something else.
    runBinary: (binary, args) => ({ command: "yarn", args: ["exec", binary, ...args] })
  },
  bun: {
    lockfiles: ["bun.lock", "bun.lockb"],
    runScript: (script, args) => ({ command: "bun", args: ["run", script, ...args] }),
    runBinary: (binary, args) => ({ command: "bun", args: ["x", "--no-install", binary, ...args] })
  },
  // Comes last, because a lockfile of npm is often left over from before a project changed to another one.
  npm: {
    lockfiles: ["package-lock.json", "npm-shrinkwrap.json"],
    runScript: (script, args) => ({ command: "npm", args: ["run", script, "--", ...args] }),
    runBinary: (binary, args) => ({ command: "npm", args: ["exec", "--no", "--", binary, ...args] })
  }
} satisfies Record<string, PackageManager>

/** Finds the project's package manager by the nearest lockfile, in its folder or above it. Every computer with Node has npm. */
export async function findPackageManager(projectDir: string): Promise<PackageManager> {
  for (const manager of Object.values(PACKAGE_MANAGERS)) {
    const found = await Promise.all(manager.lockfiles.map((name) => fileExists(path.join(projectDir, name))))

    if (found.includes(true)) {
      return manager
    }
  }

  const parent = path.dirname(projectDir)

  return parent === projectDir ? PACKAGE_MANAGERS.npm : findPackageManager(parent)
}
