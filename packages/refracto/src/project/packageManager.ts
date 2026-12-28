import path from "node:path"
import { fileExists } from "../adapters/files.ts"

export interface Command {
  command: string
  args: readonly string[]
}

export interface PackageManager {
  name: "bun" | "npm" | "pnpm" | "yarn"
  lockfiles: readonly string[]
  /** Runs a script from `package.json`, and passes the arguments on to it. */
  runScript(script: string, args: readonly string[]): Command
  /** Runs a program of an installed package, and never downloads one. */
  runBinary(binary: string, args: readonly string[]): Command
  /** Adds packages that are only needed during development. `isWorkspaceRoot` is for pnpm and Yarn 1. */
  addPackages(packages: readonly string[], options: { isWorkspaceRoot: boolean }): Command
}

const PACKAGE_MANAGERS = {
  pnpm: {
    name: "pnpm",
    lockfiles: ["pnpm-lock.yaml"],
    runScript: (script, args) => ({ command: "pnpm", args: ["run", script, ...args] }),
    runBinary: (binary, args) => ({ command: "pnpm", args: ["exec", binary, ...args] }),
    addPackages: (packages, { isWorkspaceRoot }) => ({
      command: "pnpm",
      args: ["add", "--save-dev", ...(isWorkspaceRoot ? ["--workspace-root"] : []), ...packages]
    })
  },
  yarn: {
    name: "yarn",
    lockfiles: ["yarn.lock"],
    runScript: (script, args) => ({ command: "yarn", args: ["run", script, ...args] }),
    // `yarn run` would prefer a script named `storybook`, which most projects have for something else.
    runBinary: (binary, args) => ({ command: "yarn", args: ["exec", binary, ...args] }),
    addPackages: (packages, { isWorkspaceRoot }) => ({
      command: "yarn",
      args: ["add", "--dev", ...(isWorkspaceRoot ? ["--ignore-workspace-root-check"] : []), ...packages]
    })
  },
  bun: {
    name: "bun",
    lockfiles: ["bun.lock", "bun.lockb"],
    runScript: (script, args) => ({ command: "bun", args: ["run", script, ...args] }),
    runBinary: (binary, args) => ({ command: "bun", args: ["x", "--no-install", binary, ...args] }),
    addPackages: (packages) => ({ command: "bun", args: ["add", "--dev", ...packages] })
  },
  // Comes last, because a lockfile of npm is often left over from before a project changed to another one.
  npm: {
    name: "npm",
    lockfiles: ["package-lock.json", "npm-shrinkwrap.json"],
    runScript: (script, args) => ({ command: "npm", args: ["run", script, "--", ...args] }),
    runBinary: (binary, args) => ({ command: "npm", args: ["exec", "--no", "--", binary, ...args] }),
    addPackages: (packages) => ({ command: "npm", args: ["install", "--save-dev", ...packages] })
  }
} satisfies Record<string, PackageManager>

export interface Lockfile {
  /** The folder that it is in, where the packages are installed. */
  folder: string
  manager: PackageManager
}

/** Finds the nearest lockfile, in the project's folder or above it. */
export async function findLockfile(projectDir: string): Promise<Lockfile | null> {
  for (const manager of Object.values(PACKAGE_MANAGERS)) {
    const found = await Promise.all(manager.lockfiles.map((name) => fileExists(path.join(projectDir, name))))

    if (found.includes(true)) {
      return { folder: projectDir, manager }
    }
  }

  const parent = path.dirname(projectDir)

  return parent === projectDir ? null : findLockfile(parent)
}

/** Finds the project's package manager by the nearest lockfile. Every computer with Node has npm. */
export async function findPackageManager(projectDir: string): Promise<PackageManager> {
  return (await findLockfile(projectDir))?.manager ?? PACKAGE_MANAGERS.npm
}
