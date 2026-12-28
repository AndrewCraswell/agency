import { Button, type ButtonProps } from "@fluentui/react-components"
import { Add20Regular } from "@fluentui/react-icons"
import { usePageLink } from "../../hooks/usePageLink.ts"

export type NewProjectButtonProps = Pick<ButtonProps, "appearance" | "size">

export function NewProjectButton(props: NewProjectButtonProps) {
  const newProjectLink = usePageLink({ to: "/projects/new" })

  return (
    <Button as="a" {...props} icon={<Add20Regular />} {...newProjectLink}>
      New project
    </Button>
  )
}
