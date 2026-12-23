import type { RunRecord } from "../contracts/runRecord.ts"

const names = new Intl.ListFormat("en-GB", { type: "conjunction" })

/** Warns that some changes may only come from files that didn't load, such as a font from another website. */
export function describeUnreachableHosts({ unreachableHosts }: Pick<RunRecord, "unreachableHosts">): string | null {
  if (unreachableHosts.length === 0) {
    return null
  }

  return `Files from ${names.format(unreachableHosts)} didn't load, so stories can look different without a real change. Check the connection and run again.`
}
