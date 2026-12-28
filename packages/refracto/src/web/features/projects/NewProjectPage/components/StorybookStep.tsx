import { Button } from "@fluentui/react-components"
import { Folder20Regular, FolderSearch24Regular, Open20Regular } from "@fluentui/react-icons"
import { useState } from "react"
import type { ProjectOrganization, ProjectStorybook, ListedRepository } from "../../../../../review/model.ts"
import { useFindStorybooksQuery } from "../../../../shared/api/reviewApi.ts"
import { FolderDialog } from "../../../../shared/components/FolderDialog/FolderDialog.tsx"
import { LoadError } from "../../../../shared/components/LoadError/LoadError.tsx"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { storybookIn } from "../NewProjectPage.utils.ts"
import { StorybooksSkeleton } from "./NewProjectSkeleton.tsx"
import { ProjectForm } from "./ProjectForm.tsx"

export interface StorybookStepProps {
  repository: ListedRepository
  organizations: readonly ProjectOrganization[]
  onChooseOther: () => void
}

/** Looks for Storybooks in a repository, and lets someone point at one that it didn't find. */
export function StorybookStep({ repository, organizations, onChooseOther }: StorybookStepProps) {
  const { path, url, canPush } = repository
  // Looking through a large repository takes a while, so it only happens once.
  const query = useFindStorybooksQuery(path, { skip: !canPush, refetchOnFocus: false })
  const { data: found, error, isFetching, refetch } = query
  const [added, setAdded] = useState<ProjectStorybook | null>(null)
  const chooseOther = <Button onClick={onChooseOther}>Choose another repository</Button>

  if (!canPush) {
    return (
      <Placeholder
        icon={<FolderSearch24Regular />}
        title={`You need write access to ${path}`}
        actions={
          <>
            <Button as="a" appearance="primary" icon={<Open20Regular />} href={url} target="_blank" rel="noreferrer">
              Open repository
            </Button>
            {chooseOther}
          </>
        }
      >
        Without it, you can’t add the workflow file.
      </Placeholder>
    )
  }

  if (error && !found) {
    return (
      <LoadError
        subject="The Storybooks"
        comfort="Nothing is lost."
        error={error}
        isRetrying={isFetching}
        onRetry={refetch}
      />
    )
  }

  if (!found) {
    return <StorybooksSkeleton />
  }

  const isKnown = found.some(({ folder }) => folder === added?.folder)
  const storybooks = added && !isKnown ? [...found, added] : found

  const folderDialog = (
    <FolderDialog repository={path} onChoose={(folder) => setAdded(storybookIn(folder, path))}>
      {storybooks.length === 0 ? (
        <Button>Choose a folder</Button>
      ) : (
        <Button appearance="subtle" icon={<Folder20Regular />}>
          Choose another folder
        </Button>
      )}
    </FolderDialog>
  )

  if (storybooks.length === 0) {
    return (
      <Placeholder
        icon={<FolderSearch24Regular />}
        title={`No Storybook in ${path}`}
        actions={
          <>
            <Button appearance="primary" onClick={onChooseOther}>
              Choose another repository
            </Button>
            {folderDialog}
          </>
        }
      >
        There’s no .storybook folder on its main branch.
      </Placeholder>
    )
  }

  return (
    <ProjectForm
      key={added?.folder}
      repository={path}
      storybooks={storybooks}
      firstChoice={added?.folder ?? null}
      organizations={organizations}
      folderDialog={folderDialog}
    />
  )
}
