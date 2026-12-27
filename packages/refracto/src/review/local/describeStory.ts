import type { StoryIdentity } from "../../contracts/runRecord.ts"
import { findComponentId } from "../findComponentId.ts"

/** Splits a Storybook title such as `Components/Actions/Button` into the component and its group. */
export function describeStory({ storyId, title }: StoryIdentity) {
  const parts = title.split("/").map((part) => part.trim())

  return {
    id: findComponentId(storyId),
    component: parts.at(-1) || title,
    kind: parts.at(-2) ?? "Components"
  }
}
