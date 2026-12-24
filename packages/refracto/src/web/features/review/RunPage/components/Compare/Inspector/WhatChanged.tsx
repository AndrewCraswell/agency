import { Body1Strong, Text } from "@fluentui/react-components"
import { Camera28Regular, Checkmark48Regular, ImageOff48Regular } from "@fluentui/react-icons"
import type { Change, Shot } from "../../../../../../../review/model.ts"
import { Placeholder } from "../../../../../../shared/components/Placeholder/Placeholder.tsx"
import { Quiet } from "../../../../../../shared/components/Quiet/Quiet.tsx"
import { useInspectorStyles } from "./Inspector.styles.ts"
import { StyleChangeRow } from "./StyleChangeRow.tsx"

export interface WhatChangedProps {
  change: Change
  shot: Shot
}

/** The styles behind a change, or why there is nothing to list. */
export function WhatChanged({ change: { id, status, failure }, shot }: WhatChangedProps) {
  const classes = useInspectorStyles()

  if (!shot.after && shot.hasFailed) {
    return (
      <Placeholder isSmall icon={<Camera28Regular />} title="No new picture">
        The {failure ? "story" : "test"} failed before Refracto could take one.
      </Placeholder>
    )
  }

  if (shot.percent === null && shot.hasFailed) {
    return (
      <Placeholder isSmall icon={<Camera28Regular />} title="Not a finished picture">
        This is what the story looked like when {failure ? "it" : "its test"} failed.
      </Placeholder>
    )
  }

  if (status === "new") {
    return (
      <Placeholder isSmall icon={<Camera28Regular />} title="First picture of this story">
        Approve it to make it the baseline.
      </Placeholder>
    )
  }

  if (status === "removed") {
    return (
      <Placeholder isSmall icon={<Camera28Regular />} title="This story is gone">
        Approve it to remove its baseline.
      </Placeholder>
    )
  }

  if (!shot.isChanged && shot.toDecide === "picture") {
    return (
      <Placeholder isSmall icon={<Camera28Regular />} title="Looks the same">
        It needs a new baseline, because the computer that takes the pictures has changed.
      </Placeholder>
    )
  }

  if (!shot.isChanged) {
    return (
      <Placeholder isSmall icon={<Checkmark48Regular />} title="No change here">
        This mode looks the same as before.
      </Placeholder>
    )
  }

  if (shot.isBeforeMissing) {
    return (
      <Placeholder isSmall icon={<ImageOff48Regular />} title="Nothing to compare with">
        The approved picture isn’t on this computer. To get it back, run Refracto on a version without this change, such
        as main. Then run it here again.
        {shot.isUncompared && (
          <>
            {" "}
            To approve the story without comparing it, run{" "}
            <Text font="monospace">
              refracto accept <span className={classes.storyId}>{id}</span>
            </Text>{" "}
            in the terminal.
          </>
        )}
      </Placeholder>
    )
  }

  return (
    <section>
      <Body1Strong as="h3" className={classes.heading}>
        What changed
      </Body1Strong>
      {shot.styles === null && <Quiet>Refracto can’t say which styles changed yet.</Quiet>}
      {shot.styles?.map((style) => (
        <StyleChangeRow key={`${style.property} ${style.part ?? ""}`} style={style} />
      ))}
    </section>
  )
}
