import { createDemoSource } from "../../../demo/createDemoSource.ts"
import type {
  Change,
  Conversation,
  PeopleSearch,
  Person,
  ReviewRule,
  RunDetails,
  RunSummary,
  Shot
} from "../../review/model.ts"

/*
 * The demo project's data, for stories of components that get theirs from a page.
 */
const source = createDemoSource()
const runs = await source.listRuns()
const accessibility = await source.loadAccessibility()
const conversations = await source.listConversations("1042")
const everyone = await source.findPeople("")
const { rules } = await source.loadReviewSettings()

export const sampleTeam = await source.listTeam()
export const sampleComponents = await source.listComponents()
export const reviewRun = await findRun("1042")

/** 156 changes, with many reviewers. */
export const crowdedRun = await findRun("1050", createDemoSource({ isCrowded: true }))

/** Six changes that many screenshots share. */
export const wideRun = await findRun("1039")

/** Its card ignores the day it was updated. */
const textRun = await findRun("1043")

async function findRun(id: string, from = source): Promise<RunDetails> {
  return find(await from.loadRun(id), `run ${id}`)
}

export function sampleRun(id: string): RunSummary {
  return find(
    runs.find((run) => run.id === id),
    `run ${id}`
  )
}

export function sampleChange(id: string): Change {
  return find(
    reviewRun.changes.find((change) => change.id === id),
    id
  )
}

export function sampleShot(id: string): Shot {
  return find(sampleChange(id).shots[0], `picture of ${id}`)
}

/** A story that ignores one of its words, which is why its pictures to compare are different ones. */
export function sampleIgnoringShot(): Shot {
  return find(textRun.changes.find(({ id }) => id === "card--elevated")?.shots[0], "picture with an ignored word")
}

/** One of the conversations about `reviewRun`. */
export function sampleConversation(id: string): Conversation {
  return find(
    conversations.find((conversation) => conversation.id === id),
    `conversation ${id}`
  )
}

export function samplePerson(id: string): Person {
  return find(
    everyone.people.find((person) => person.id === id),
    `person ${id}`
  )
}

export function sampleSearch(text: string): Promise<PeopleSearch> {
  return source.findPeople(text)
}

export function sampleProblem(id: string) {
  const problem = find(
    accessibility.problems.find((candidate) => candidate.id === id),
    id
  )

  return { problem, issue: find(problem.issues[0], `issue of ${id}`) }
}

function find<T>(value: T | null | undefined, name: string): T {
  if (value === null || value === undefined) {
    throw new Error(`The demo has no ${name}.`)
  }

  return value
}

/** A rule that names a group, by the name of the group. */
export function sampleRule(name: string): ReviewRule {
  return find(
    rules.find(({ reviewer }) => reviewer.kind === "group" && reviewer.group.name === name),
    `rule for ${name}`
  )
}
