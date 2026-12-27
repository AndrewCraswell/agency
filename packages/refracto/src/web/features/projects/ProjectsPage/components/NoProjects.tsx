import { Button } from "@fluentui/react-components"
import { Image48Regular } from "@fluentui/react-icons"
import { useClipboard } from "@mantine/hooks"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"

export interface NoProjectsProps {
  company: string | null
}

const MESSAGE_LASTS_MS = 2000

/** For someone who can look at projects, but not create the first one. */
export function NoProjects({ company }: NoProjectsProps) {
  const clipboard = useClipboard({ timeout: MESSAGE_LASTS_MS })

  return (
    <Placeholder
      icon={<Image48Regular />}
      title={`${company ?? "This company"} has no projects yet`}
      actions={
        <Button
          onClick={() => clipboard.copy(`Could you create our first project in Refracto? ${globalThis.location.href}`)}
        >
          {clipboard.copied ? "Copied" : "Copy a message"}
        </Button>
      }
    >
      An admin or a reviewer can create the first one.
    </Placeholder>
  )
}
