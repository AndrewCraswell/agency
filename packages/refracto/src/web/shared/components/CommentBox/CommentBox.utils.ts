import { countBy } from "es-toolkit"
import type {
  Change,
  Conversation,
  Mention,
  PeopleGroup,
  PeopleSearch,
  RunDetails,
  Someone
} from "../../../../review/model.ts"
import { describeJob, describeSomeone, splitMentions } from "../MentionText/MentionText.utils.ts"

/** An @ that someone is typing a name after. */
export interface MentionQuery {
  /** Where the @ is. */
  start: number
  text: string
}

/** Someone who can be mentioned, with a few words that tell them apart from others. */
export interface Candidate {
  id: string
  name: string
  note: string
  person: Someone | null
  memberCount: number | null
}

export interface CandidateGroup {
  label: string
  candidates: readonly Candidate[]
}

export interface MentionContext {
  /** The person who is writing, who has no reason to mention themselves. */
  meId: string | undefined
  run: RunDetails
  conversation?: Conversation
  change?: Change
}

const NAME_BEING_TYPED = /(?:^|\s)@([\p{L}.]*(?: \p{L}*)?)$/u
const MOST_PEOPLE = 5
const MOST_GUESTS = 2
/** How many people to suggest before anyone types a letter. */
const SUGGESTED = 3

/** Finds the name that someone is typing right before the caret, if they are typing one. */
export function findMentionQuery(text: string, caret: number, mentions: readonly Mention[]): MentionQuery | null {
  const before = text.slice(0, caret)
  const typed = NAME_BEING_TYPED.exec(before)?.[1]
  const isDone = splitMentions(before.trimEnd(), mentions).at(-1)?.mention

  return typed === undefined || isDone ? null : { start: caret - typed.length - 1, text: typed }
}

/** Puts text into other text, with a space before it if it needs one. Returns where the caret goes. */
export function insertText(text: string, caret: number, added: string): { text: string; caret: number } {
  const before = text.slice(0, caret)
  const start = before && !/\s$/.test(before) ? `${before} ` : before

  return { text: `${start}${added}${text.slice(caret)}`, caret: start.length + added.length }
}

/** Replaces what someone typed after the @ with the whole name. */
export function completeMention(text: string, query: MentionQuery, name: string): { text: string; caret: number } {
  const start = `${text.slice(0, query.start)}@${name} `

  return { text: `${start}${text.slice(query.start + query.text.length + 1).trimStart()}`, caret: start.length }
}

/** Before anyone types, the people closest to the picture. After that, everyone whose name fits. */
export function groupCandidates(found: PeopleSearch, query: string, context: MentionContext): CandidateGroup[] {
  const people = found.people.filter(({ id }) => id !== context.meId)
  const groups = query
    ? [
        ...nameMatches(people, context.run),
        { label: "Teams", candidates: found.groups.map(toGroupCandidate) },
        guests(people)
      ]
    : [
        ...closestPeople(people, context),
        { label: "Teams", candidates: found.groups.slice(0, 1).map(toGroupCandidate) }
      ]

  return groups.filter(({ candidates }) => candidates.length > 0)
}

function closestPeople(people: readonly Someone[], { run, conversation, change }: MentionContext): CandidateGroup[] {
  const members = people.filter(({ canOpenProject }) => canOpenProject)
  const isTalking = ({ id }: Someone) => conversation?.messages.some(({ author }) => author.id === id) ?? false
  const talking = members.filter(isTalking)
  const owners = members.filter((person) => !isTalking(person) && person.id === change?.owner?.id)
  const close = [...talking, ...owners]
  const others = members.filter((person) => !close.includes(person)).slice(0, Math.max(1, SUGGESTED - close.length))
  const describe = (list: readonly Someone[]) => list.map((person) => toCandidate(person, describeSomeone(person, run)))

  return [
    { label: "In this conversation", candidates: describe(talking) },
    { label: change ? `Owns ${change.title}` : "Owns this", candidates: describe(owners) },
    { label: close.length > 0 ? "Others here" : "People", candidates: describe(others) }
  ]
}

function nameMatches(people: readonly Someone[], run: RunDetails): CandidateGroup[] {
  const count = countBy(people, ({ name }) => name)
  const members = people.filter(({ canOpenProject }) => canOpenProject).slice(0, MOST_PEOPLE)

  return [
    {
      label: "People",
      candidates: members.map((person) =>
        // Two people with the same name can only be told apart by what they do.
        toCandidate(person, count[person.name] === 1 ? describeSomeone(person, run) : describeJob(person))
      )
    }
  ]
}

function guests(people: readonly Someone[]): CandidateGroup {
  return {
    label: "Can’t open this project yet",
    candidates: people
      .filter(({ canOpenProject }) => !canOpenProject)
      .slice(0, MOST_GUESTS)
      .map((person) => toCandidate(person, describeJob(person)))
  }
}

function toCandidate(person: Someone, note: string): Candidate {
  return { id: person.id, name: person.name, note, person, memberCount: null }
}

function toGroupCandidate({ id, name, memberCount }: PeopleGroup): Candidate {
  return { id, name, note: `${memberCount} people`, person: null, memberCount }
}

/** Splits a name around the letters that someone typed, which start one of its words. */
export function splitName(name: string, query: string): [before: string, hit: string, after: string] {
  const start = query ? ` ${name.toLowerCase()}`.indexOf(` ${query.toLowerCase()}`) : -1

  return start === -1
    ? [name, "", ""]
    : [name.slice(0, start), name.slice(start, start + query.length), name.slice(start + query.length)]
}
