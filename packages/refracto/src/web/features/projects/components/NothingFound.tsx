import { Button } from "@fluentui/react-components"
import { Search48Regular } from "@fluentui/react-icons"
import { Placeholder } from "../../../shared/components/Placeholder/Placeholder.tsx"

export interface NothingFoundProps {
  filter: string
  /** What the search looks at, such as "the names of projects". */
  scope: string
  onClear: () => void
}

export function NothingFound({ filter, scope, onClear }: NothingFoundProps) {
  return (
    <Placeholder
      icon={<Search48Regular />}
      title={`No project called “${filter.trim()}”`}
      actions={<Button onClick={onClear}>Clear search</Button>}
    >
      Search looks at {scope}.
    </Placeholder>
  )
}
