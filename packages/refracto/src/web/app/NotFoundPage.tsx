import { Button } from "@fluentui/react-components"
import { DocumentSearch32Regular } from "@fluentui/react-icons"
import { Placeholder } from "../shared/components/Placeholder/Placeholder.tsx"
import { usePageLink } from "../shared/hooks/usePageLink.ts"

export function NotFoundPage() {
  const runsLink = usePageLink({ to: "/runs" })

  return (
    <Placeholder
      isPageTitle
      icon={<DocumentSearch32Regular />}
      title="This page doesn’t exist"
      actions={
        <Button as="a" appearance="primary" {...runsLink}>
          Go to runs
        </Button>
      }
    >
      The link may be wrong or out of date.
    </Placeholder>
  )
}
