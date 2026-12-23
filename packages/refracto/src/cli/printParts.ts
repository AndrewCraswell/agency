import { planCaptures } from "../engine/capturePlan.ts"
import { divideRun } from "../engine/runParts.ts"
import { readStories } from "../engine/storybookBuild.ts"
import { loadConfig } from "./config.ts"
import { print } from "./output.ts"

/** Tells CI how many machines this Storybook is worth. Each entry of the list is a value for `run --part`. */
export async function printParts(buildDir: string): Promise<void> {
  const { modes } = await loadConfig(process.cwd())
  const captures = planCaptures(await readStories(buildDir), modes)

  print(JSON.stringify(divideRun(captures.length).map(({ index, count }) => `${index}/${count}`)))
}
