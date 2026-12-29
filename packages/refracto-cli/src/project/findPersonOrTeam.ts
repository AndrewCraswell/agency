import { CommandError } from "@better-apps/refracto/commandError"
import type { Mention } from "@better-apps/refracto/review/model"
import { z } from "zod"
import { firstLine } from "../viewRun.ts"
import { askProject, type DashboardProject } from "./openDashboard.ts"

const foundSchema = z.object({
  people: z.array(z.object({ id: z.string(), name: z.string(), email: z.string().nullable() })),
  groups: z.array(z.object({ id: z.string(), name: z.string(), memberCount: z.number() }))
})

/** Finds someone who is in the project, or a team, by their name or email address. */
export async function findPersonOrTeam(dashboard: DashboardProject, name: string): Promise<Mention> {
  const isEmail = name.includes("@")
  const { people, groups } = await askProject(dashboard, `people?text=${encodeURIComponent(name)}`, foundSchema)
  const wanted = name.toLowerCase()

  const found = [
    ...people.map(({ email, ...person }) => ({ ...person, email, memberCount: null })),
    ...groups.map((group) => ({ ...group, email: null }))
  ]

  const exact = found.filter((one) => [one.name.toLowerCase(), one.email?.toLowerCase()].includes(wanted))
  const fitting = exact.length > 0 || isEmail ? exact : found
  const [first] = fitting

  if (!first || fitting.length > 1) {
    const names = fitting.map((one) => firstLine(one.email ? `${one.name} (${one.email})` : one.name))

    throw new CommandError(
      first ? `Several people fit ${name}: ${names.join(", ")}.` : `Nobody is called ${name}, or you can't see them.`,
      { code: "personNotFound", next: "refracto people" }
    )
  }

  return { id: first.id, name: first.name, memberCount: first.memberCount }
}
