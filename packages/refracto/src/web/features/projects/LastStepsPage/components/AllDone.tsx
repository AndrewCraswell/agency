import { Button } from "@fluentui/react-components"
import { CheckmarkCircle48Filled, Link20Regular } from "@fluentui/react-icons"
import { CopyButton } from "../../../../shared/components/CopyButton/CopyButton.tsx"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { usePageLink } from "../../../../shared/hooks/usePageLink.ts"
import { projectAddress } from "../../../../shared/projectAddress.ts"

export interface AllDoneProps {
  name: string
}

export function AllDone({ name }: AllDoneProps) {
  const runsLink = usePageLink({ to: "/runs" })

  return (
    <Placeholder
      icon={<CheckmarkCircle48Filled />}
      title={`${name} is ready`}
      actions={
        <>
          <Button as="a" appearance="primary" {...runsLink}>
            Go to runs
          </Button>
          <CopyButton
            icon={<Link20Regular />}
            label="Copy link for your team"
            text={`${globalThis.location.origin}${projectAddress}/runs`}
          />
        </>
      }
    >
      The next pull request shows only what moved.
    </Placeholder>
  )
}
