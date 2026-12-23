import { Button } from "@fluentui/react-components"
import { DocumentSearch32Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import { Placeholder } from "../shared/components/Placeholder/Placeholder.tsx"

export function NotFoundPage() {
  const navigate = useNavigate()

  return (
    <Placeholder
      isPageTitle
      icon={<DocumentSearch32Regular />}
      title="This page doesn’t exist"
      actions={
        <Button appearance="primary" onClick={() => navigate({ to: "/runs" })}>
          Go to runs
        </Button>
      }
    >
      The link may be wrong or out of date.
    </Placeholder>
  )
}
