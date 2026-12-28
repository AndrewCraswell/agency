import { Body1, Button } from "@fluentui/react-components"
import { Building48Regular } from "@fluentui/react-icons"
import { useDisclosure } from "@mantine/hooks"
import type { CompanyChange } from "../../../../../../review/model.ts"
import { useGetCompanyQuery, useUpdateCompanyMutation } from "../../../../../shared/api/reviewApi.ts"
import { RenameDialog } from "../../../../../shared/components/RenameDialog/RenameDialog.tsx"
import { useSave } from "../../../../../shared/hooks/useSave.ts"
import { SettingChoice } from "../SettingChoice.tsx"
import { SettingRow } from "../SettingRow.tsx"
import { SettingRows } from "../SettingRows.tsx"
import { SettingsProblem } from "../SettingsProblem.tsx"
import { CompanyDomains } from "./CompanyDomains.tsx"
import { CompanySkeleton } from "./CompanySkeleton.tsx"

const ROLES = [
  { value: "reviewer", label: "Reviewer" },
  { value: "viewer", label: "Viewer" }
] as const

/** What holds for everyone in the company that has the open project. */
export function CompanySettings() {
  const save = useSave()
  const [isRenaming, renaming] = useDisclosure()
  const [updateCompany, { isLoading }] = useUpdateCompanyMutation()
  const { data: company, error, isFetching, refetch } = useGetCompanyQuery()

  if (!company) {
    return error ? (
      <SettingsProblem
        icon={<Building48Regular />}
        subject="Your company’s settings"
        error={error}
        isRetrying={isFetching}
        onRetry={refetch}
      />
    ) : (
      <CompanySkeleton />
    )
  }

  const { name, domains, newPeopleRole, canChange } = company

  const change = (next: CompanyChange) => void save("The change wasn’t saved", () => updateCompany(next).unwrap())

  return (
    <>
      <SettingRows>
        <SettingRow title="Company name" note={name}>
          {canChange && (
            <Button aria-label="Rename the company" onClick={renaming.open}>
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
      <CompanyDomains company={name} domains={domains} canChange={canChange} />
      {isRenaming && (
        <RenameDialog
          title="Rename the company"
          name={name}
          isSaving={isLoading}
          onRename={(next) => updateCompany({ name: next }).unwrap()}
          onClose={renaming.close}
        />
      )}
    </>
  )
}
