import { Button, type ButtonProps } from "@fluentui/react-components"
import { Add20Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"

export type NewProjectButtonProps = Pick<ButtonProps, "appearance" | "size">

export function NewProjectButton(props: NewProjectButtonProps) {
  const navigate = useNavigate()

  return (
    <Button {...props} icon={<Add20Regular />} onClick={() => navigate({ to: "/projects/new" })}>
      New project
    </Button>
  )
}
