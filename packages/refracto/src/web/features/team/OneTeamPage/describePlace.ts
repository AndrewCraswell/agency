import type { ProjectChoice } from "../../../../review/model.ts"

/** Such as "contoso/web-ui, packages/forms". */
export function describePlace({ repository, folder }: Pick<ProjectChoice, "folder" | "repository">): string {
  return [repository, folder].filter(Boolean).join(", ")
}
