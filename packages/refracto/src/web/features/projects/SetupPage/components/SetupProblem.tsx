import { Button } from "@fluentui/react-components"
import { Image48Regular, Search48Regular } from "@fluentui/react-icons"
import { describeError } from "../../../../shared/api/describeError.ts"
import { connectUrl } from "../../../../shared/api/signInApi.ts"
import { ConnectionPicture } from "../../../../shared/components/ConnectionPicture/ConnectionPicture.tsx"
import { LoadError, type LoadErrorProps } from "../../../../shared/components/LoadError/LoadError.tsx"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { useConnectionProblem } from "../../../../shared/hooks/useConnectionProblem.ts"
import { usePageLink } from "../../../../shared/hooks/usePageLink.ts"
import { useSetupProblemStyles } from "./SetupProblem.styles.ts"

export type SetupProblemProps = Pick<LoadErrorProps, "error" | "isRetrying" | "onRetry">

/** Says why someone can't set up this project, and what helps. */
export function SetupProblem({ error, isRetrying, onRetry }: SetupProblemProps) {
  const classes = useSetupProblemStyles()
  const projectsLink = usePageLink({ to: "/projects" })
  const connectionProblem = useConnectionProblem()
  const { isMissing, isNotImplemented, message, reason } = describeError(error)

  const allProjects = (
    <Button as="a" {...projectsLink}>
      All projects
    </Button>
  )

  if (isMissing) {
    return <Placeholder icon={<Search48Regular />} title="This project doesn’t exist" actions={allProjects} />
  }

  if (reason === "notConnected" || reason === "connectionExpired") {
    return (
      <Placeholder
        picture={
          <div className={classes.picture}>
            <ConnectionPicture />
          </div>
        }
        title={reason === "notConnected" ? "Connect GitHub to set up this project" : "Connect GitHub again"}
        actions={
          <Button as="a" appearance="primary" href={connectUrl(location.pathname)}>
            Connect GitHub
          </Button>
        }
      >
        {connectionProblem}
      </Placeholder>
    )
  }

  if (isNotImplemented || reason === "viewer") {
    return <Placeholder icon={<Image48Regular />} title={message} actions={allProjects} />
  }

  return (
    <LoadError
      subject="This project"
      comfort="Nothing is lost."
      error={error}
      isRetrying={isRetrying}
      onRetry={onRetry}
    />
  )
}
