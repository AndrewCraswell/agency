import { Button } from "@fluentui/react-components"
import { PersonClock24Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import { CopyButton } from "../../../../shared/components/CopyButton/CopyButton.tsx"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"

export interface AskAdminProps {
  company: string | null
}

/** For someone who can look at projects, but not create any. */
export function AskAdmin({ company }: AskAdminProps) {
  const navigate = useNavigate()

  return (
    <Placeholder
      icon={<PersonClock24Regular />}
      title={company ? `Ask an admin of ${company}` : "Ask an admin of your company"}
      actions={
        <>
          <CopyButton
            appearance="primary"
            label="Copy a message"
            text={`Could you create a project for us in Refracto? ${globalThis.location.href}`}
          />
          <Button onClick={() => navigate({ to: "/projects" })}>All projects</Button>
        </>
      }
    >
      Viewers can look at projects, but not create them.
    </Placeholder>
  )
}
