import { Body1, Button } from "@fluentui/react-components"
import { Building48Regular } from "@fluentui/react-icons"
import { useDisclosure } from "@mantine/hooks"
import type { OrganizationChange } from "../../../../../../review/model.ts"
import { useGetOrganizationQuery, useUpdateOrganizationMutation } from "../../../../../shared/api/reviewApi.ts"
import { RenameDialog } from "../../../../../shared/components/RenameDialog/RenameDialog.tsx"
import { useSave } from "../../../../../shared/hooks/useSave.ts"
import { SettingChoice } from "../SettingChoice.tsx"
import { SettingRow } from "../SettingRow.tsx"
import { SettingRows } from "../SettingRows.tsx"
import { SettingsProblem } from "../SettingsProblem.tsx"
import { OrganizationDomains } from "./OrganizationDomains.tsx"
import { OrganizationSkeleton } from "./OrganizationSkeleton.tsx"

const ROLES = [
  { value: "reviewer", label: "Reviewer" },
  { value: "viewer", label: "Viewer" }
] as const

/** What holds for everyone in the organization that has the open project. */
export function OrganizationSettings() {
  const save = useSave()
  const [isRenaming, renaming] = useDisclosure()
  const [updateOrganization, { isLoading }] = useUpdateOrganizationMutation()
  const { data: organization, error, isFetching, refetch } = useGetOrganizationQuery()

  if (!organization) {
    return error ? (
      <SettingsProblem
        icon={<Building48Regular />}
        subject="Your organization’s settings"
        error={error}
        isRetrying={isFetching}
        onRetry={refetch}
      />
    ) : (
      <OrganizationSkeleton />
    )
  }

  const { name, domains, newPeopleRole, canChange } = organization

  const change = (next: OrganizationChange) =>
    void save("The change wasn’t saved", () => updateOrganization(next).unwrap())

  return (
    <>
      <SettingRows>
        <SettingRow title="Organization name" note={name}>
          {canChange && (
            <Button aria-label="Rename the organization" onClick={renaming.open}>
              Rename
            </Button>
          )}
        </SettingRow>
        <SettingRow title="New people join as">
          {canChange ? (
            <SettingChoice
              label="New people join as"
              value={newPeopleRole}
              options={ROLES}
              onChange={(role) => change({ newPeopleRole: role })}
            />
          ) : (
            <Body1>{ROLES.find(({ value }) => value === newPeopleRole)?.label}</Body1>
          )}
        </SettingRow>
      </SettingRows>
      <OrganizationDomains organization={name} domains={domains} canChange={canChange} />
      {isRenaming && (
        <RenameDialog
          title="Rename the organization"
          name={name}
          isSaving={isLoading}
          onRename={(next) => updateOrganization({ name: next }).unwrap()}
          onClose={renaming.close}
        />
      )}
    </>
  )
}
