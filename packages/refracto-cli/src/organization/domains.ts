import { CommandError } from "@better-apps/refracto/commandError"
import { findTextStream, print, printJson } from "../output.ts"
import { repeatProject } from "../repeatOption.ts"
import { confirmChange, type ConfirmFlags } from "../saveChange.ts"
import type { ChangeView } from "../screens/drawChange.ts"
import { drawGroups } from "../screens/drawGroups.ts"
import type { Row } from "../screens/drawRows.ts"
import { systemKeys } from "../signIn/keyStore.ts"
import { readTerminal } from "../terminal/readTerminal.ts"
import { describeAge, firstLine } from "../viewRun.ts"
import { whileAsking } from "../whileAsking.ts"
import { openOrganization, type Domain, type Organization } from "./openOrganization.ts"
import { changeTeams, type TeamFlags } from "./teams.ts"

/** The same words as in the dashboard. */
const STATES = {
  verified: { label: "Verified", tone: "good" },
  waiting: { label: "Waiting for the record", tone: "new" },
  notFound: { label: "Not found", tone: "changed" }
} as const satisfies Record<Domain["state"], NonNullable<Row["marks"]>[number]>

/** What tests replace. */
const PARTS = { keys: systemKeys, now: () => new Date() }

/** Lists the email domains of an organization. Everyone with an address there can join by themselves. */
export async function listDomains(
  { json = false, project }: TeamFlags,
  { keys, now }: typeof PARTS = PARTS
): Promise<void> {
  const output = findTextStream()
  const terminal = await readTerminal(output)
  const load = async () => (await openOrganization(project, keys)).readDetails()
  const { name, domains, canChange } = await whileAsking("Getting the domains", terminal, output, load())

  if (json) {
    printJson({ organization: name, domains: domains.map(describeDomain) })

    return
  }

  const place = repeatProject(project)
  const lost = domains.find(({ state }) => state === "notFound")

  const add = { command: `refracto domains add <domain>${place}`, reason: "Let everyone with an address there join" }

  const view = {
    title: firstLine(name),
    groups:
      domains.length === 0
        ? []
        : [
            { name: "", rows: domains.map((domain) => describeRow(domain, now())) },
            ...domains.flatMap(({ name: domain, record }) =>
              record ? [{ name: `Add this TXT record to ${firstLine(domain)}`, rows: describeRecord(record) }] : []
            )
          ],
    empty: "No domains yet",
    next: lost
      ? [{ command: `refracto domains check ${lost.name}${place}`, reason: "Look for the record again" }]
      : [add]
  }

  print(drawGroups(canChange ? view : { ...view, next: [] }, terminal))
}

/** Adds a domain. It counts once its record shows that it belongs to the organization. */
export async function addDomain(name: string, flags: TeamFlags, keys = systemKeys): Promise<void> {
  const chosen = name.trim().toLowerCase()

  await changeTeams(flags, keys, async ({ changeDomain }, place) => {
    const domain = await changeDomain("organization/domains", { method: "POST", body: { name: chosen } })

    return { answer: describeDomain(domain), view: viewDomain(domain, `Added ${firstLine(domain.name)}`, place) }
  })
}

/** Looks for the record of a domain again. */
export async function checkDomain(name: string, flags: TeamFlags, keys = systemKeys): Promise<void> {
  await changeTeams(flags, keys, async (organization, place) => {
    const { path } = await findDomain(organization, name)
    const domain = await organization.changeDomain(`${path}/check`, { method: "POST" })
    const title = domain.state === "verified" ? "is verified" : "is being checked again"

    return { answer: describeDomain(domain), view: viewDomain(domain, `${firstLine(domain.name)} ${title}`, place) }
  })
}

/** Removes a domain. The people who joined with it stay. Returns the exit code. */
export async function removeDomain(
  name: string,
  { project, ...flags }: ConfirmFlags & TeamFlags,
  keys = systemKeys
): Promise<number> {
  return confirmChange(flags, async () => {
    const organization = await openOrganization(project, keys)
    const { domain, path, organizationName } = await findDomain(organization, name)
    const shown = firstLine(domain.name)
    const place = firstLine(organizationName)

    return {
      question: {
        title: `Remove ${shown} from ${place}?`,
        detail: `Everyone who is in ${place} stays. New people with an address at ${shown} need an invitation.`,
        action: "Remove"
      },
      async save() {
        await organization.change(path, { method: "DELETE" })

        return { answer: { removed: domain.name }, view: { title: `Removed ${shown}`, items: [], next: [] } }
      }
    }
  })
}

async function findDomain({ readDetails }: Organization, name: string) {
  const { name: organizationName, domains } = await readDetails()
  const wanted = name.trim().toLowerCase()
  const domain = domains.find((other) => other.name.toLowerCase() === wanted)

  if (!domain) {
    throw new CommandError(`The organization doesn't have the domain ${name}.`, {
      code: "invalidOption",
      next: "refracto domains"
    })
  }

  return { domain, organizationName, path: `organization/domains/${encodeURIComponent(domain.name)}` }
}

function viewDomain({ name, record }: Domain, title: string, place: string): ChangeView {
  if (!record) {
    return { title, items: [], next: [] }
  }

  return {
    title,
    items: [
      { name: "TXT record", detail: firstLine(record.name) },
      { name: "Value", detail: firstLine(record.value) }
    ],
    next: [{ command: `refracto domains check ${name}${place}`, reason: "Look for the record" }]
  }
}

const describeRecord = ({ name, value }: NonNullable<Domain["record"]>): Row[] => [
  { name: "Name", details: [firstLine(name)], isWhole: true },
  { name: "Value", details: [firstLine(value)], isWhole: true }
]

const describeRow = ({ name, state, checkedAt }: Domain, now: Date): Row => ({
  name: firstLine(name),
  details: [state === "notFound" && checkedAt ? `Checked ${describeAge(checkedAt, now)}` : "", ""],
  marks: [STATES[state]]
})

/** The README explains every field. */
const describeDomain = ({ name, state, checkedAt, record, isShared }: Domain) => ({
  name,
  state,
  checkedAt,
  record,
  shared: isShared
})
