import { Body1Strong, Button } from "@fluentui/react-components"
import { Dismiss20Regular } from "@fluentui/react-icons"
import { Hint } from "../../../../../shared/components/Hint/Hint.tsx"
import { useCommentsPanel } from "../../../useCommentsPanel.ts"
import { useCommentsHeadingStyles } from "./CommentsHeading.styles.ts"

export function CommentsHeading() {
  const classes = useCommentsHeadingStyles()

  return (
    <div className={classes.heading}>
      <Body1Strong as="h2" className={classes.title}>
        Comments
      </Body1Strong>
      <CloseComments />
    </div>
  )
}

export function CloseComments() {
  const { close } = useCommentsPanel()

  return (
    <Hint label="Close comments">
      <Button appearance="subtle" icon={<Dismiss20Regular />} onClick={close} />
    </Hint>
  )
}
