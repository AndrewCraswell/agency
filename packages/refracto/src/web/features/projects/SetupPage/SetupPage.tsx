import { Body1, Button, Link, Subtitle1 } from "@fluentui/react-components"
import { Folder20Regular, Image48Regular, Search48Regular } from "@fluentui/react-icons"
import { useDocumentTitle } from "@mantine/hooks"
import { useNavigate, useParams } from "@tanstack/react-router"
import { describeError } from "../../../shared/api/describeError.ts"
import { useGetProjectSetupQuery } from "../../../shared/api/reviewApi.ts"
import { DetailHeader } from "../../../shared/components/DetailHeader/DetailHeader.tsx"
import { GitHubLogo } from "../../../shared/components/GitHubLogo/GitHubLogo.tsx"
import { LoadError } from "../../../shared/components/LoadError/LoadError.tsx"
import { Placeholder } from "../../../shared/components/Placeholder/Placeholder.tsx"
import { ProjectBadge } from "../../../shared/components/ProjectBadge/ProjectBadge.tsx"
import { CapturePlaces } from "./components/CapturePlaces.tsx"
import { SetupMenu } from "./components/SetupMenu.tsx"
import { SetupSkeleton } from "./components/SetupSkeleton.tsx"
import { WorkflowFile } from "./components/WorkflowFile.tsx"
import { useSetupPageStyles } from "./SetupPage.styles.ts"
import { describeWorkflow } from "./SetupPage.utils.ts"
import { useSetupChoice } from "./useSetupChoice.ts"

const NO_RUN = { newestRun: null, waiting: null }

/** Connects a new project to its repository: where the pictures are taken, and the workflow that does it. */
export function SetupPage() {
  const classes = useSetupPageStyles()
  const navigate = useNavigate()
  const { projectId = "" } = useParams({ strict: false })
  const choice = useSetupChoice()
  const { currentData: setup, error, isFetching, refetch } = useGetProjectSetupQuery(projectId)
  useDocumentTitle(`${setup ? `Set up ${setup.name}` : "Set up a project"} - Refracto`)

  if (error && !setup) {
    const { isMissing, isNotImplemented, message } = describeError(error)
    const allProjects = <Button onClick={() => navigate({ to: "/projects" })}>All projects</Button>

    if (isMissing) {
      return <Placeholder icon={<Search48Regular />} title="This project doesn’t exist" actions={allProjects} />
    }

    if (isNotImplemented) {
      return <Placeholder icon={<Image48Regular />} title={message} actions={allProjects} />
    }

    return (
      <LoadError
        subject="This project"
        comfort="Nothing is lost."
        error={error}
        isRetrying={isFetching}
        onRetry={refetch}
      />
    )
  }

  if (!setup) {
    return <SetupSkeleton />
  }

  const lines = describeWorkflow(setup, choice)

  return (
    <>
      <DetailHeader
        back={{ to: "/projects", label: "Back to projects" }}
        title={
          <span className={classes.heading}>
            <Subtitle1 as="h1" className={classes.title}>
              {setup.name}
            </Subtitle1>
            <ProjectBadge project={NO_RUN} />
          </span>
        }
        facts={
          <span className={classes.facts}>
            <span className={classes.fact}>
              <GitHubLogo />
              <Link href={setup.repositoryUrl} target="_blank" rel="noreferrer">
                {setup.repository}
              </Link>
            </span>
            {setup.folder && (
              <span className={classes.fact}>
                <Folder20Regular />
                <Body1>{setup.folder}</Body1>
              </span>
            )}
          </span>
        }
        actions={<SetupMenu setup={setup} lines={lines} />}
      />
      <div className={classes.page}>
        <CapturePlaces projectId={setup.id} />
        <WorkflowFile setup={setup} lines={lines} />
      </div>
    </>
  )
}
