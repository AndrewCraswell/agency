import type { ReviewAccess } from "../../../../../review/model.ts"
import { ProjectHeader } from "../../../../shared/components/ProjectHeader/ProjectHeader.tsx"
import { ProjectMenu } from "../../../../shared/components/ProjectHeader/ProjectMenu.tsx"

export const BACK_TO_RUNS = { to: "/runs", label: "Back to runs" } as const

export interface FirstPicturesHeaderProps {
  name: string
  /** Undefined when nobody can tell. */
  access: ReviewAccess | undefined
}

export function FirstPicturesHeader({ name, access }: FirstPicturesHeaderProps) {
  return (
    <ProjectHeader
      back={BACK_TO_RUNS}
      name={name}
      need="review"
      repository={access?.repository ?? null}
      folder={access?.folder ?? null}
      actions={<ProjectMenu />}
    />
  )
}
