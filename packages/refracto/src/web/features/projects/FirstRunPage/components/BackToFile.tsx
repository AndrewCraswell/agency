import { Button, type ButtonProps } from "@fluentui/react-components"
import { useNavigate } from "@tanstack/react-router"

export interface BackToFileProps extends Pick<ButtonProps, "appearance"> {
  projectId: string
}

/** Opens the workflow, and keeps it open although the first run has started. */
export function BackToFile({ projectId, appearance }: BackToFileProps) {
  const navigate = useNavigate()

  return (
    <Button
      appearance={appearance}
      onClick={() =>
        navigate({
          to: "/projects/setup/$projectId",
          params: { projectId },
          search: (current) => ({ ...current, file: "open" })
        })
      }
    >
      Back to the file
    </Button>
  )
}
