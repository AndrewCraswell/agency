import { sumBy } from "es-toolkit"
import type { BrowserCounts } from "../contracts/captureFarm.ts"
import { browserNames, type BrowserName } from "../contracts/captureRunner.ts"
import { combinedEnvironment } from "../engine/combinedEnvironment.ts"
import type { MachineDescription } from "../engine/farmCrew.ts"

interface Group {
  browsers: BrowserName[]
  work: number
  missing: number
  wanted: number
  description?: MachineDescription
}

/** Keep a machine with the browsers it opened. Only a tight machine limit makes browsers share. */
export function browserSchedule(counts: BrowserCounts = {}, limit: number) {
  const selected = browserNames.filter((name) => counts[name] !== undefined)

  if (selected.length < 2 || limit === 1) {
    return null
  }

  const groups: Group[] = Array.from({ length: Math.min(limit, selected.length) }, () => ({
    browsers: [],
    work: 0,
    wanted: 0,
    missing: 0
  }))

  const assigned = new Map<string, Group>()
  const groupOf = (machine: string) => assigned.get(machine)!

  const inGroup = (machines: Iterable<string>, group: Group) =>
    [...machines].filter((machine) => groupOf(machine) === group).length

  // Place the largest browser first, then fill the lightest group.
  for (const name of selected.toSorted((a, b) => counts[b]! - counts[a]!)) {
    const group = groups.find((item) => !item.browsers.length) ?? groups.reduce((a, b) => (a.work <= b.work ? a : b))
    group.browsers.push(name)
    group.work += counts[name]!
  }

  return {
    minimum: groups.length,
    browsers: (machine: string) => groupOf(machine).browsers,
    together: (a: string, b: string) => groupOf(a) === groupOf(b),
    size: (machine: string, machines: Iterable<string>) => inGroup(machines, groupOf(machine)),
    hasEnough: (machine: string, crew: Iterable<string>) => inGroup(crew, groupOf(machine)) >= groupOf(machine).wanted,
    assign(machine: string, live: Set<string>, replaced?: string) {
      const load = (group: Group) => group.work / Math.max(1, inGroup(live, group))
      const missing = groups.filter((group) => group.missing > 0)

      const next = missing.length
        ? missing.reduce((a, b) => (load(a) >= load(b) ? a : b))
        : (groups.find((group) => !inGroup(live, group)) ?? groups.reduce((a, b) => (load(a) >= load(b) ? a : b)))

      const group = replaced ? groupOf(replaced) : next
      assigned.set(machine, group)

      if (!replaced) {
        group.wanted += 1
        group.missing = Math.max(0, group.missing - 1)
      }
    },
    missing(
      work: (browsers: BrowserName[]) => number,
      remaining: (browsers: BrowserName[]) => number,
      count: (work: number, browsers: BrowserName[]) => number,
      live: Set<string>
    ) {
      return sumBy(groups, (group) => {
        group.work = work(group.browsers)
        group.wanted = inGroup(live, group)
        group.missing = Math.min(
          count(group.work, group.browsers),
          Math.max(0, remaining(group.browsers) - group.wanted)
        )

        return group.missing
      })
    },
    /** Round each browser's share up because fractional machines can't run another browser. */
    needed(count: (work: number) => number, live: Set<string>) {
      return sumBy(groups, (group) => {
        group.wanted = Math.min(inGroup(live, group), count(group.work))

        return group.wanted
      })
    },
    ready(machine: string, text: string): string | null {
      groupOf(machine).description ??= JSON.parse(text)
      const descriptions = groups.flatMap((group) => group.description ?? [])

      if (descriptions.length !== groups.length) {
        return null
      }

      const first = descriptions[0]!
      const environment = combinedEnvironment(descriptions.flatMap(({ environment: item }) => item.browsers ?? [item]))

      return JSON.stringify({ ...first, environment })
    }
  }
}
