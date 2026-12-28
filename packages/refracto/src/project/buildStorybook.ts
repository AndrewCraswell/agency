import { rm } from "node:fs/promises"
import path from "node:path"
import { fileExists } from "../adapters/files.ts"
import { readPackageFile } from "./packageFile.ts"
import { findPackageManager } from "./packageManager.ts"
import { runOrFail } from "./processes.ts"
import type { ReportProgress } from "./progress.ts"
import { forgetStorybook } from "./savedStorybook.ts"

/** Builds the Storybook the way the project does it itself, and puts it in `outputDir`. */
export async function buildStorybook(
  options: { projectDir: string; outputDir: string; buildScript: string | undefined },
  report: ReportProgress
): Promise<void> {
  const { projectDir, outputDir, buildScript } = options
  const { scripts } = await readPackageFile(projectDir)
  const script = findBuildScript(scripts, buildScript)
  const packageManager = await findPackageManager(projectDir)
  const flags = ["--output-dir", outputDir]
  const index = path.join(outputDir, "index.json")

  const { command, args } =
    script === null
      ? packageManager.runBinary("storybook", ["build", ...flags])
      : packageManager.runScript(script, flags)

  report({ type: "building", command: script ?? "storybook build" })
  const startedAt = performance.now()
  await forgetStorybook(outputDir)
  // A script that ignores the folder would otherwise leave the last Storybook there, and nobody would notice.
  await rm(index, { force: true })
  await runOrFail(command, args, projectDir)

  if (!(await fileExists(index))) {
    throw new Error(
      `\`${script ?? "storybook build"}\` finished, but there is no Storybook in ${outputDir}. Refracto adds \`--output-dir\` to the end of the script, so the command that builds the Storybook has to come last in it. You can also name another script in \`buildScript\`, or build the Storybook yourself and pass \`--build-dir\`.`
    )
  }

  report({ type: "built", ms: performance.now() - startedAt })
}

/**
 * Finds the script that builds the Storybook: in the same order as Chromatic, then by similar names, then by what it runs.
 * Returns null when the project has none, so that Storybook's own command has to do it.
 */
export function findBuildScript(scripts: Readonly<Record<string, string>>, name?: string): string | null {
  const names = Object.keys(scripts)

  if (name !== undefined && !names.includes(name)) {
    throw new Error(
      `\`buildScript\` is "${name}", but package.json has no script with that name. It has ${names.join(", ") || "none"}.`
    )
  }

  return (
    name ??
    names.find((script) => script === "build-storybook") ??
    names.find((script) => scripts[script]?.startsWith("build-storybook")) ??
    names.find((script) => /^build.*storybook$/i.test(script)) ??
    // A longer name is often a variant for something else, such as `build:storybook:docs`.
    names.find((script) => /^build.*storybook/i.test(script)) ??
    // The shortest name comes first here, too.
    names.toSorted((left, right) => left.length - right.length).find((script) => endsWithBuild(scripts[script]!)) ??
    null
  )
}

/** Whether the last command of a script builds a Storybook. Refracto's own arguments go to that one. */
function endsWithBuild(script: string): boolean {
  const lastCommand = script.split(/&&|\|\||[;|&]/).at(-1)!

  return /(?:^|[\s/])(?:storybook|sb) build(?:\s|$)|:build-storybook(?:[\s:]|$)/.test(lastCommand)
}
