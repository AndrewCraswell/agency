import { Button, type ButtonProps } from "@fluentui/react-components"
import { usePageLink } from "../../../../shared/hooks/usePageLink.ts"

export interface BackToFileProps extends Pick<ButtonProps, "appearance"> {
  projectId: string
}

/** Opens the workflow, and keeps it open although the first run has started. */
export function BackToFile({ projectId, appearance }: BackToFileProps) {
  const link = usePageLink({
    to: "/projects/setup/$projectId",
    params: { projectId },
    search: (current) => ({ ...current, file: "open" })
  })

  return (
    <Button as="a" {...link} appearance={appearance}>
      Back to the file
    </Button>
  )
}
