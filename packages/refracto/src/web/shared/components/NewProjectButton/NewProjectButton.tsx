import { Button, type ButtonProps } from "@fluentui/react-components"
import { Add20Regular } from "@fluentui/react-icons"
import { usePageLink } from "../../hooks/usePageLink.ts"
import { useNewProjectButtonStyles } from "./NewProjectButton.styles.ts"

export type NewProjectButtonProps = Pick<ButtonProps, "appearance" | "size">

export function NewProjectButton(props: NewProjectButtonProps) {
  const classes = useNewProjectButtonStyles()
  const link = usePageLink({ to: "/projects/new" })

  return (
    <Button as="a" {...props} {...link} icon={<Add20Regular />} className={classes.root}>
      New project
    </Button>
  )
}
