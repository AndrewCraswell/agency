import { Body1Strong, Button, Subtitle1 } from "@fluentui/react-components"
import { useMediaQuery } from "@mantine/hooks"
import { useRef } from "react"
import type { CodeAccount, ProjectOrganization } from "../../../../../review/model.ts"
import { useGetRepositoriesQuery } from "../../../../shared/api/reviewApi.ts"
import { GitHubLogo } from "../../../../shared/components/GitHubLogo/GitHubLogo.tsx"
import { LoadError } from "../../../../shared/components/LoadError/LoadError.tsx"
import { usePageLink } from "../../../../shared/hooks/usePageLink.ts"
import { useNewProjectChoice } from "../useNewProjectChoice.ts"
import { FormActions } from "./FormActions.tsx"
import { StorybooksSkeleton } from "./NewProjectSkeleton.tsx"
import { STEPS_QUERY, useNewProjectStepsStyles } from "./NewProjectSteps.styles.ts"
import { RepositoryPicker } from "./RepositoryPicker.tsx"
import { StorybookStep } from "./StorybookStep.tsx"

export interface NewProjectStepsProps {
  account: CodeAccount
  accounts: readonly CodeAccount[]
  /** Those where the person can create projects. */
  organizations: readonly ProjectOrganization[]
}

/** The repositories, and beside them what is in the chosen one. A narrow window shows one after the other. */
export function NewProjectSteps({ account, accounts, organizations }: NewProjectStepsProps) {
  const classes = useNewProjectStepsStyles()
  const projectsLink = usePageLink({ to: "/projects" })
  const search = useRef<HTMLInputElement>(null)
  const isNarrow = useMediaQuery(STEPS_QUERY, false, { getInitialValueInEffect: false })
  const { repositoryPath, step, chooseAccount, chooseRepository, goTo } = useNewProjectChoice()
  const { currentData: repositories, error, isFetching, refetch } = useGetRepositoriesQuery(account.id)

  // People most likely want what they worked on last.
  const repository =
    repositories?.find(({ path }) => path === repositoryPath) ??
    repositories?.find(({ canPush }) => canPush) ??
    repositories?.[0]

  function handleChooseOther() {
    if (isNarrow) {
      void goTo("repository")
    } else {
      search.current?.focus()
    }
  }

  if (error && !repositories) {
    return (
      <LoadError
        subject="Your repositories"
        comfort="Nothing is lost."
        error={error}
        isRetrying={isFetching}
        onRetry={refetch}
      />
    )
  }

  return (
    <div className={classes.root}>
      {(!isNarrow || step === "repository" || (repositories && !repository)) && (
        <section aria-label="Repository" className={classes.repositories}>
          <Subtitle1 as="h2" className={classes.title}>
            Repository
          </Subtitle1>
          <RepositoryPicker
            key={account.id}
            search={search}
            account={account}
            accounts={accounts}
            repositories={repositories ?? null}
            chosen={repository?.path ?? null}
            onChooseAccount={chooseAccount}
            onChoose={chooseRepository}
          />
          {isNarrow && repository && (
            <FormActions>
              <Button appearance="primary" onClick={() => goTo("storybook")}>
                Next
              </Button>
              <Button as="a" {...projectsLink}>
                Cancel
              </Button>
            </FormActions>
          )}
        </section>
      )}
      {(repository || !repositories) && (!isNarrow || step === "storybook") && (
        <section aria-label="Storybook" className={classes.storybooks}>
          {isNarrow && repository && (
            <div className={classes.chosen}>
              <GitHubLogo />
              <Body1Strong wrap={false} truncate className={classes.chosenName}>
                {repository.path}
              </Body1Strong>
              <Button appearance="transparent" onClick={handleChooseOther}>
                Change
              </Button>
            </div>
          )}
          <Subtitle1 as="h2" className={classes.title}>
            Storybook
          </Subtitle1>
          {repository ? (
            <StorybookStep
              key={repository.path}
              repository={repository}
              organizations={organizations}
              onChooseOther={handleChooseOther}
            />
          ) : (
            <StorybooksSkeleton />
          )}
        </section>
      )}
    </div>
  )
}
