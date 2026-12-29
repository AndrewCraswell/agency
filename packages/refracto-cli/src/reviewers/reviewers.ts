import { CommandError } from "@better-apps/refracto/commandError"
import { plural } from "@better-apps/refracto/plural"
import { sortBy, uniqBy } from "es-toolkit"
import { describeDashboardRun, repeatRun, type OtherRunFlags } from "../otherRun.ts"
import { findTextStream, print, printJson } from "../output.ts"
import { findPersonOrTeam } from "../project/findPersonOrTeam.ts"
import { readProjectOfRun } from "../project/findRun.ts"
import { loadDashboardRun, type DashboardRunRecord, type Reviewer } from "../project/loadDashboardRun.ts"
import { openDashboard, type DashboardProject, type ProjectQuestion } from "../project/openDashboard.ts"
import { saveChange } from "../saveChange.ts"
import { drawGroups } from "../screens/drawGroups.ts"
import { systemKeys, type KeyStore } from "../signIn/keyStore.ts"
import { readTerminal } from "../terminal/readTerminal.ts"
import { describeOrigin, firstLine } from "../viewRun.ts"
import { whileAsking } from "../whileAsking.ts"
import { describeReviewer, groupReviewers } from "./describeReviewers.ts"

export interface ReviewerFlags extends OtherRunFlags {
  json?: boolean | undefined
}

interface OpenRun extends DashboardRunRecord {
  dashboard: DashboardProject
  /** The options that name exactly this run in the next command, with a space in front. */
  options: string
}

/** Someone who gets asked, or who doesn't have to answer anymore. */
interface Chosen {
  id: string
  name: string
}

/** What tests replace. */
const PARTS = { keys: systemKeys, now: () => new Date() }

/** Lists who reviews a run. Without a run, the newest one. */
export async function listReviewers(
  { json = false, ...flags }: ReviewerFlags,
  { keys, now }: typeof PARTS = PARTS
): Promise<void> {
  const output = findTextStream()
  const terminal = await readTerminal(output)
  const open = await whileAsking("Getting the reviewers", terminal, output, openRun(flags, keys))

  if (json) {
    return printJson(describeRun(open))
  }

  const { title, age } = describeOrigin(open.run, now())

  const view = {
    title,
    right: age,
    groups: groupReviewers(open.reviewers, now()),
    empty: "Nobody reviews this run",
    next:
      open.outcome === "review"
        ? [{ command: `refracto reviewers add <name>${open.options}`, reason: "Ask someone to review it" }]
        : []
  }

  print(drawGroups(view, terminal))
}

/** Asks people to review a run, or changes whether it waits for them. */
export async function addReviewers(
  names: readonly string[],
  { required = false, ...flags }: ReviewerFlags & { required?: boolean | undefined },
  keys: KeyStore = systemKeys
): Promise<void> {
  checkNames(names, "refracto people")

  await changeReviewers(flags, keys, {
    find: async ({ dashboard }) => Promise.all(names.map((name) => findPerson(dashboard, name))),
    question: { method: "PUT", body: { isOptional: !required } },
    describe: (people) => ({
      title: `Asked ${plural(people.length, "person", "people")} to review this run`,
      detail: required ? "Required" : "Optional"
    })
  })
}

/** Takes people out of the reviewers of a run. */
export async function removeReviewers(
  names: readonly string[],
  flags: ReviewerFlags,
  keys: KeyStore = systemKeys
): Promise<void> {
  checkNames(names, "refracto reviewers")

  await changeReviewers(flags, keys, {
    find: async (open) => names.map((name) => findReviewer(open, name)),
    question: { method: "DELETE", body: {} },
    describe: (people) => ({ title: `Removed ${plural(people.length, "reviewer")}`, detail: "" })
  })
}

async function changeReviewers(
  flags: ReviewerFlags,
  keys: KeyStore,
  {
    find,
    question,
    describe
  }: {
    find: (open: OpenRun) => Promise<readonly Chosen[]>
    question: ProjectQuestion
    describe: (people: readonly Chosen[]) => { title: string; detail: string }
  }
): Promise<void> {
  await saveChange(flags, async () => {
    const open = await openRun(flags, keys)
    // Everyone is known before the first change, so a wrong name changes nothing.
    const people = uniqBy(await find(open), ({ id }) => id)
    const awaited = new Set(open.reviewers.flatMap(({ person, isOptional }) => (isOptional ? [] : [person.id])))
    const address = `runs/${encodeURIComponent(open.run.id)}/reviewers`

    // The last person whom the run waits for ends its review, and nobody can change its reviewers after that. So those go
    // last, one after the other.
    for (const { id } of sortBy(people, [({ id }) => Number(awaited.has(id))])) {
      if (!(await open.dashboard.ask(`${address}/${encodeURIComponent(id)}`, question))) {
        throw new CommandError("You can't open this run anymore, or it's gone.", { code: "noRun" })
      }
    }

    const after = { ...open, ...(await loadDashboardRun(open.dashboard, open.run.id)) }
    const { title, detail } = describe(people)
    const isOver = open.outcome === "review" && (after.outcome === "approved" || after.outcome === "rejected")

    return {
      answer: describeRun(after),
      view: {
        title: isOver ? `${title}. The run is ${after.outcome} now` : title,
        items: people.map(({ name }) => ({ name: firstLine(name), detail })),
        next: [{ command: `refracto reviewers${open.options}`, reason: "See who reviews it" }]
      }
    }
  })
}

async function openRun(flags: OtherRunFlags, keys: KeyStore): Promise<OpenRun> {
  const { run: name, project } = flags
  const dashboard = await openDashboard(project ?? (name && readProjectOfRun(name)), keys)
  const found = await loadDashboardRun(dashboard, name)

  return { ...found, dashboard, options: repeatRun(found.run.id, flags) }
}

const describeRun = ({ dashboard, run, reviewers, ...standing }: OpenRun) => ({
  run: describeDashboardRun(run, { ...standing, projectAddress: dashboard.address }),
  reviewers: reviewers.map(describeReviewer)
})

async function findPerson(dashboard: DashboardProject, name: string): Promise<Chosen> {
  const found = await findPersonOrTeam(dashboard, name)

  if (found.memberCount !== null) {
    throw new CommandError(`${firstLine(found.name)} is a team. Name the people who should review the run.`, {
      code: "personNotFound",
      next: "refracto people"
    })
  }

  return found
}

function findReviewer({ reviewers, options }: OpenRun, name: string): Chosen {
  const wanted = name.toLowerCase()
  const isSame = (text: string | null) => text?.toLowerCase() === wanted
  const isLike = ({ person }: Reviewer) => person.name.toLowerCase().includes(wanted)

  const exact = reviewers.filter(({ person }) => [person.id, person.name, person.email].some(isSame))
  const fitting = exact.length > 0 ? exact : reviewers.filter(isLike)
  const [first] = fitting

  if (!first || fitting.length > 1) {
    const names = fitting.map(({ person }) => firstLine(person.name)).join(", ")

    throw new CommandError(first ? `Several reviewers fit ${name}: ${names}.` : `${name} doesn't review this run.`, {
      code: "personNotFound",
      next: `refracto reviewers${options}`
    })
  }

  return first.person
}

function checkNames(names: readonly string[], next: string): void {
  if (names.length === 0) {
    throw new CommandError("Name at least one person.", { code: "namesNeeded", next })
  }
}
