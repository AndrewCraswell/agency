import type { ReactNode } from "react"
import { DetailHeader } from "../../../../shared/components/DetailHeader/DetailHeader.tsx"

export interface TeamHeaderProps {
  title: ReactNode
  actions?: ReactNode
}

export function TeamHeader({ title, actions }: TeamHeaderProps) {
  return (
    <DetailHeader
      back={{ to: "/team", tab: "teams", label: "Back to teams" }}
      title={title}
      facts={null}
      actions={actions}
    />
  )
}
