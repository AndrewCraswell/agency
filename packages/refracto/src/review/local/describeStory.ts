import type { StoryIdentity } from "../../contracts/runRecord.ts"

/** Splits a Storybook title such as `Components/Actions/Button` into the component and its group. */
export function describeStory({ storyId, title }: StoryIdentity): { id: string; component: string; kind: string } {
  const parts = title.split("/").map((part) => part.trim())

  return {
    id: storyId.split("--")[0] ?? storyId,
    component: parts.at(-1) || title,
    kind: parts.at(-2) ?? "Components"
  }
}
