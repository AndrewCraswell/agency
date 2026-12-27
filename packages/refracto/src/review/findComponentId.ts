/** Storybook starts the ID of every story with its component, as in `button--primary`. */
export function findComponentId(storyId: string): string {
  return storyId.split("--")[0] ?? storyId
}
