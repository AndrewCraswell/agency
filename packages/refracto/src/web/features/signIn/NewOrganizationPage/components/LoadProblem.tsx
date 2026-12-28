import { Button } from "@fluentui/react-components"
import { describeError } from "../../../../shared/api/describeError.ts"
import { usePageLink } from "../../../../shared/hooks/usePageLink.ts"
import { FirstScene } from "../../components/FirstScene.tsx"
import { SignInLayout } from "../../components/SignInLayout.tsx"
import { useNewOrganizationPageStyles } from "../NewOrganizationPage.styles.ts"
import { ActionButton } from "./ActionButton.tsx"

export interface LoadProblemProps {
  error: unknown
  isRetrying: boolean
  onRetry: () => void
}

export function LoadProblem({ error, isRetrying, onRetry }: LoadProblemProps) {
  const classes = useNewOrganizationPageStyles()
  const projectsLink = usePageLink({ to: "/projects" })
  const { message, isNotImplemented } = describeError(error)

  return (
    <SignInLayout
      title={isNotImplemented ? message : "This page didn’t load"}
      intro={isNotImplemented ? undefined : message}
      scene={<FirstScene />}
    >
      <div className={classes.buttons}>
        {isNotImplemented ? (
          <Button as="a" size="large" {...projectsLink}>
            All projects
          </Button>
        ) : (
          <ActionButton size="large" label="Try again" busyLabel="Trying again" isBusy={isRetrying} onClick={onRetry} />
        )}
      </div>
    </SignInLayout>
  )
}
