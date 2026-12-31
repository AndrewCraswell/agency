import { findClosestNames } from "../closestNames.ts"
import { captureKey, parseKey } from "../contracts/captureMode.ts"
import type { StoryIdentity } from "../contracts/runRecord.ts"

const choices = new Intl.ListFormat("en", { type: "disjunction" })

/** Whether one of the names is this story's ID, which covers every mode, or its ID and mode. */
export function isNamed({ key, storyId }: Pick<StoryIdentity, "key" | "storyId">, names: readonly string[]): boolean {
  return names.includes(storyId) || names.includes(key)
}

/** Picks the captures that someone named. A name that fits nothing stops the run, with the names that come closest. */
export function pickNamedStories(plan: readonly StoryIdentity[], names: readonly string[]): StoryIdentity[] {
  const unknown = names.filter((name) => !plan.some((story) => isNamed(story, [name])))

  if (unknown.length > 0) {
    throw new Error(unknown.map((name) => describeUnknownName(name, plan)).join("\n"))
  }

  return plan.filter((story) => isNamed(story, names))
}

function describeUnknownName(name: string, plan: readonly StoryIdentity[]): string {
  const { storyId, mode } = parseKey(name)
  const modes = plan.flatMap((story) => (story.storyId === storyId ? [story.mode] : []))

  if (modes.length > 0) {
    return `${storyId} has no mode named ${mode}. It has ${modes.join(", ")}.`
  }

  const hasMode = plan.some((story) => story.mode === mode)

  const closest = findClosestNames(
    hasMode ? storyId : name,
    plan.map((story) => story.storyId)
  )

  const hint =
    closest.length > 0
      ? `Did you mean ${choices.format(closest.map((id) => (hasMode ? captureKey(id, mode) : id)))}?`
      : `Use a story ID, such as ${plan[0]?.storyId}.`

  return `This Storybook has no story to capture named ${name}. ${hint}`
}
