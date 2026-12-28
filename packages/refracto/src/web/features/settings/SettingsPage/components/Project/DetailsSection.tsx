import { Button } from "@fluentui/react-components"
import { useDisclosure } from "@mantine/hooks"
import { useGetProjectDetailsQuery, useUpdateProjectMutation } from "../../../../../shared/api/reviewApi.ts"
import { FolderDialog } from "../../../../../shared/components/FolderDialog/FolderDialog.tsx"
import { RenameDialog } from "../../../../../shared/components/RenameDialog/RenameDialog.tsx"
import { Section } from "../../../../../shared/components/Section/Section.tsx"
import { describeFolder } from "../../../../../shared/folders.ts"
import { useSave } from "../../../../../shared/hooks/useSave.ts"
import { SettingRow } from "../SettingRow.tsx"
import { SettingRows } from "../SettingRows.tsx"
import { AudienceChoice } from "./AudienceChoice.tsx"
import { Guests } from "./Guests.tsx"

/** What the project is called, where it is, and who can open it. On someone's own computer, its files say that. */
export function DetailsSection() {
  const save = useSave()
  const [isRenaming, renaming] = useDisclosure()
  const [updateProject, { isLoading }] = useUpdateProjectMutation()
  const { data: details } = useGetProjectDetailsQuery()

  if (!details) {
    return null
  }

  const { name, folder, repository, canChange } = details

  const change = (next: Parameters<typeof updateProject>[0]) =>
    void save("The change wasn’t saved", () => updateProject(next).unwrap())

  return (
    <Section title="General">
      <SettingRows>
        <SettingRow title="Name" note={name}>
          {canChange && (
            <Button aria-label="Rename the project" onClick={renaming.open}>
              Rename
            </Button>
          )}
        </SettingRow>
        <SettingRow title="Folder" note={describeFolder(folder)}>
          {canChange && (
            <FolderDialog repository={repository} onChoose={(chosen) => change({ folder: chosen })}>
              <Button aria-label="Change the folder">Change</Button>
            </FolderDialog>
          )}
        </SettingRow>
        <SettingRow title="Who can open it">
          <AudienceChoice details={details} onChange={change} />
        </SettingRow>
      </SettingRows>
      <Guests project={details} />
      {isRenaming && (
        <RenameDialog
          title="Rename the project"
          name={name}
          isSaving={isLoading}
          onRename={(next) => updateProject({ name: next }).unwrap()}
          onClose={renaming.close}
        />
      )}
    </Section>
  )
}
