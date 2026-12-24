import { Tag } from "@fluentui/react-components"
import type { Standard } from "../../../../../../../review/model.ts"

/** Names the part of WCAG that a rule checks. */
export function StandardTags({ criterion, level }: Standard) {
  return (
    <>
      <Tag size="extra-small" appearance="outline">
        {criterion ? `WCAG ${criterion}` : "Best practice"}
      </Tag>
      {level && (
        <Tag size="extra-small" appearance="outline">
          Level {level}
        </Tag>
      )}
    </>
  )
}
