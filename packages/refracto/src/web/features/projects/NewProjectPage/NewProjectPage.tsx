import { Button, Subtitle1 } from "@fluentui/react-components"
import { Image48Regular } from "@fluentui/react-icons"
import { useDocumentTitle } from "@mantine/hooks"
import { useNavigate } from "@tanstack/react-router"
import { describeError } from "../../../shared/api/describeError.ts"
import { useGetNewProjectOptionsQuery } from "../../../shared/api/reviewApi.ts"
import { DetailHeader } from "../../../shared/components/DetailHeader/DetailHeader.tsx"
import { LoadError } from "../../../shared/components/LoadError/LoadError.tsx"
import { Placeholder } from "../../../shared/components/Placeholder/Placeholder.tsx"
import { NewProjectSkeleton } from "./components/NewProjectSkeleton.tsx"
import { NewProjectStart } from "./components/NewProjectStart.tsx"
import { useNewProjectPageStyles } from "./NewProjectPage.styles.ts"

/** Turns a Storybook in someone's repository into a project. */
export function NewProjectPage() {
  const classes = useNewProjectPageStyles()
  const navigate = useNavigate()
  const { data: options, error, isFetching, refetch } = useGetNewProjectOptionsQuery()
  const problem = error && !options ? describeError(error) : null
  useDocumentTitle("New project - Refracto")

  return (
    <>
      <DetailHeader
        back={{ to: "/projects", label: "Back to projects" }}
        title={
          <Subtitle1 as="h1" className={classes.title}>
            New project
          </Subtitle1>
        }
        facts={null}
      />
      {problem?.isNotImplemented && (
        <Placeholder
          icon={<Image48Regular />}
          title={problem.message}
          actions={<Button onClick={() => navigate({ to: "/projects" })}>All projects</Button>}
        />
      )}
      {problem && !problem.isNotImplemented && (
        <LoadError
          subject="Your repositories"
          comfort="Nothing is lost."
          error={error}
          isRetrying={isFetching}
          onRetry={refetch}
        />
      )}
      {!options && !problem && <NewProjectSkeleton />}
      {options && <NewProjectStart options={options} />}
    </>
  )
}
