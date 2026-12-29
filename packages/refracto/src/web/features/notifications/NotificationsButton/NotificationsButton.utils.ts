import { uniq } from "es-toolkit"
import type { Notice } from "../../../../review/model.ts"
import { formatDay } from "../../../shared/format.ts"
import { projectAddress } from "../../../shared/projectAddress.ts"

export interface NoticeDay {
  /** Such as "Today" or "20 December". */
  name: string
  notices: readonly Notice[]
}

export function groupByDay(notices: readonly Notice[], now: Date): readonly NoticeDay[] {
  const dayOf = ({ createdAt }: Notice) => formatDay(createdAt, now, "long")

  return uniq(notices.map(dayOf)).map((name) => ({
    name,
    notices: notices.filter((notice) => dayOf(notice) === name)
  }))
}

/** Turns the address of a page in the open project into the same page of another one. */
export function inProject(projectId: string, href: string): string {
  return `/projects/${projectId}${href.slice(projectAddress.length)}`
}
