import { Button } from "@fluentui/react-components"
import { useDisclosure } from "@mantine/hooks"
import { useGetProjectDetailsQuery } from "../../../../../shared/api/reviewApi.ts"
import { DeleteProjectDialog } from "../../../../../shared/components/DeleteProjectDialog/DeleteProjectDialog.tsx"
import { SettingRow } from "../SettingRow.tsx"
import { SettingRows } from "../SettingRows.tsx"

/** Comes last, and only for people who can change the project. */
export function DeleteSection() {
  const [isDeleting, deleting] = useDisclosure()
  const { data: details } = useGetProjectDetailsQuery()

  if (!details?.canChange) {
    return null
  }

  return (
    <SettingRows>
      <SettingRow title="Delete this project">
        <Button onClick={deleting.open}>Delete</Button>
      </SettingRow>
      {isDeleting && <DeleteProjectDialog hasRuns project={details} onClose={deleting.close} />}
    </SettingRows>
  )
}
