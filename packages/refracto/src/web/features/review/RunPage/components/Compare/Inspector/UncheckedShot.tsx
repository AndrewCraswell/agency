import { SubtractCircle24Regular } from "@fluentui/react-icons"
import type { Screenshot } from "../../../../../../../review/verdicts.ts"
import { CodeLine } from "./CodeLine.tsx"
import { EmptyTab } from "./EmptyTab.tsx"

/** Says why nobody knows whether a screenshot has accessibility issues. */
export function UncheckedShot({ shot }: Pick<Screenshot, "shot">) {
  if (shot.isRemoved) {
    return <EmptyTab icon={<SubtractCircle24Regular />} title="This story is gone" />
  }

  if (shot.hasFailed) {
    return (
      <EmptyTab icon={<SubtractCircle24Regular />} title="Not checked">
        The {shot.test?.message ? "test" : "story"} failed first.
      </EmptyTab>
    )
  }

  if (shot.checkOffBy === "story") {
    return (
      <EmptyTab icon={<SubtractCircle24Regular />} title="Accessibility checks are off">
        This story’s parameters turn them off.
      </EmptyTab>
    )
  }

  return (
    <div>
      <EmptyTab icon={<SubtractCircle24Regular />} title="Accessibility checks are off">
        Turn them on in refracto.config.ts.
      </EmptyTab>
      <CodeLine canCopy code="accessibility: true" />
    </div>
  )
}
