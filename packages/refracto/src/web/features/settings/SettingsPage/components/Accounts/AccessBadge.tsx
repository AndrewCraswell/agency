import { Badge } from "@fluentui/react-components"
import { useGetAccessToQuery } from "../../../../../shared/api/reviewApi.ts"

export interface AccessBadgeProps {
  projectId: string
}

/** Says what someone may do in a project. Nothing while nobody can tell. */
export function AccessBadge({ projectId }: AccessBadgeProps) {
  const { data: access } = useGetAccessToQuery(projectId)

  if (!access || access.isUnknown) {
    return null
  }

  return access.refusal ? (
    <Badge appearance="tint" size="large" color="informative">
      Can look
    </Badge>
  ) : (
    <Badge appearance="tint" size="large" color="success">
      Can approve
    </Badge>
  )
}
