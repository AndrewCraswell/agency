import { Button } from "@fluentui/react-components"
import { PersonClock24Regular } from "@fluentui/react-icons"
import { CopyButton } from "../../../../shared/components/CopyButton/CopyButton.tsx"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { usePageLink } from "../../../../shared/hooks/usePageLink.ts"

export interface AskAdminProps {
  organization: string | null
}

/** For someone who can look at projects, but not create any. */
export function AskAdmin({ organization }: AskAdminProps) {
  const projectsLink = usePageLink({ to: "/projects" })

  return (
    <Placeholder
      icon={<PersonClock24Regular />}
      title={organization ? `Ask an admin of ${organization}` : "Ask an admin of your organization"}
      actions={
        <>
          <CopyButton
            appearance="primary"
            label="Copy a message"
            text={`Could you create a project for us in Refracto? ${globalThis.location.href}`}
          />
          <Button as="a" {...projectsLink}>
            All projects
          </Button>
        </>
      }
    >
      Viewers can look at projects, but not create them.
    </Placeholder>
  )
}
