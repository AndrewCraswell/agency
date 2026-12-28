import { Image48Regular } from "@fluentui/react-icons"
import { CopyButton } from "../../../../shared/components/CopyButton/CopyButton.tsx"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"

export interface NoProjectsProps {
  organization: string | null
}

/** For someone who can look at projects, but not create the first one. */
export function NoProjects({ organization }: NoProjectsProps) {
  return (
    <Placeholder
      icon={<Image48Regular />}
      title={`${organization ?? "This organization"} has no projects yet`}
      actions={
        <CopyButton
          label="Copy a message"
          text={`Could you create our first project in Refracto? ${globalThis.location.href}`}
        />
      }
    >
      An admin or a reviewer can create the first one.
    </Placeholder>
  )
}
