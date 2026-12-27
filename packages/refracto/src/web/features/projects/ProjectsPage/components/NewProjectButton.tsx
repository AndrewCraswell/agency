import { Button, type ButtonProps } from "@fluentui/react-components"
import { Add20Regular } from "@fluentui/react-icons"
import { remainingFeatures } from "../../../../../review/notImplemented.ts"
import { useNotify } from "../../../../shared/hooks/useNotify.tsx"

export type NewProjectButtonProps = Pick<ButtonProps, "appearance" | "size">

export function NewProjectButton(props: NewProjectButtonProps) {
  const notify = useNotify()

  return (
    <Button
      {...props}
      icon={<Add20Regular />}
      onClick={() => notify({ title: remainingFeatures.newProjects, intent: "info" })}
    >
      New project
    </Button>
  )
}
