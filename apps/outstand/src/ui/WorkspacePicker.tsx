import { NativeSelect, NativeSelectOption } from "@buildkitgg/shadcn/native-select"
import { useOrganization } from "../context"

export function WorkspacePicker({ all = false }: { all?: boolean }) {
  const { data, select, workspace } = useOrganization()

  return (
    <NativeSelect
      className="max-w-56 max-[1150px]:max-w-44"
      aria-label="Workspace"
      value={all ? data.selected : workspace.id}
      onChange={(e) => select(e.target.value)}
    >
      {all && <NativeSelectOption value="">All workspaces</NativeSelectOption>}
      {data.workspaces.map((c) => (
        <NativeSelectOption key={c.id} value={c.id}>
          {c.name}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  )
}
