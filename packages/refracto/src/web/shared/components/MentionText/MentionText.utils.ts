import type { Mention, RunDetails, Someone } from "../../../../review/model.ts"

/** A stretch of plain words, or the name of someone who is mentioned. */
export type TextPart = { text: string; mention: Mention | null }

/** A name in a text, and which of the mentions it is. */
interface PlacedName {
  start: number
  end: number
  index: number
}

/** A text while someone edits it, with the people who were picked for the names in it. */
export interface MentioningText {
  text: string
  mentions: readonly Mention[]
}

/** Splits a message into its words and the names in it. Two people with the same name are told apart by their order. */
export function splitMentions(text: string, mentions: readonly Mention[]): TextPart[] {
  const names = findNames(text, mentions)

  const words = (start: number, end: number): TextPart[] =>
    start < end ? [{ text: text.slice(start, end), mention: null }] : []

  return [
    ...names.flatMap(({ start, end, index }, position) => [
      ...words(names[position - 1]?.end ?? 0, start),
      { text: text.slice(start, end), mention: mentions[index] ?? null }
    ]),
    ...words(names.at(-1)?.end ?? 0, text.length)
  ]
}

function findNames(text: string, mentions: readonly Mention[]): PlacedName[] {
  const names = [...new Set(mentions.map(({ name }) => name))].sort((one, other) => other.length - one.length)

  if (names.length === 0) {
    return []
  }

  const seen = new Map<string, number>()

  return [...text.matchAll(new RegExp(`@(?:${names.map(escapePattern).join("|")})`, "g"))].map(
    ({ 0: found, index: start }) => {
      const name = found.slice(1)
      const same = mentions.flatMap((mention, index) => (mention.name === name ? [index] : []))
      const position = seen.get(name) ?? 0
      seen.set(name, position + 1)

      return { start, end: start + found.length, index: same[position] ?? same.at(-1) ?? -1 }
    }
  )
}

function escapePattern(text: string): string {
  return text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)
}

/**
 * Lists who is mentioned after an edit, in the order of the new text, so that each name stays with the person who was
 * picked for it. Those whose names are gone come last, because someone may undo the edit or paste the name elsewhere.
 */
export function followMentions(
  before: MentioningText,
  { text, caret }: { text: string; caret: number },
  picked?: { start: number; mention: Mention }
): Mention[] {
  const after = text.slice(caret)
  const unchangedEnd = before.text.endsWith(after) ? after.length : 0

  const unchangedStart = countSameStart(
    before.text.slice(0, before.text.length - unchangedEnd),
    text.slice(0, text.length - unchangedEnd)
  )

  const shift = before.text.length - text.length
  const oldNames = new Map(findNames(before.text, before.mentions).map(({ start, index }) => [start, index]))
  const everyone = picked ? [...before.mentions, picked.mention] : before.mentions

  const findOldIndex = ({ start, end }: PlacedName) => {
    if (end <= unchangedStart) {
      return oldNames.get(start)
    }

    return start >= text.length - unchangedEnd ? oldNames.get(start + shift) : undefined
  }

  const names = findNames(text, everyone).map((name) => ({
    name: everyone[name.index]?.name,
    isPicked: name.start === picked?.start,
    oldIndex: findOldIndex(name)
  }))

  const kept = new Set(names.map(({ oldIndex }) => oldIndex))
  const gone = before.mentions.filter((_, index) => !kept.has(index))

  const present = names.flatMap(({ name, isPicked, oldIndex }): Mention[] => {
    if (isPicked && picked) {
      return [picked.mention]
    }

    const returning = gone.findIndex((mention) => mention.name === name)

    const [mention] =
      oldIndex === undefined && returning !== -1
        ? gone.splice(returning, 1)
        : [before.mentions[oldIndex ?? before.mentions.findIndex((other) => other.name === name)]]

    return mention ? [mention] : []
  })

  return [...present, ...gone]
}

function countSameStart(one: string, other: string): number {
  let count = 0

  while (count < one.length && one[count] === other[count]) {
    count += 1
  }

  return count
}

/** The mentions whose names are still in a text, each once. People who share a name keep every place it has. */
export function keepMentioned(text: string, mentions: readonly Mention[]): Mention[] {
  const kept = splitMentions(text, mentions).flatMap(({ mention }) => (mention ? [mention] : []))
  const sharesName = ({ id, name }: Mention) => kept.some((other) => other.name === name && other.id !== id)

  return kept.filter((mention, index) => sharesName(mention) || kept.findIndex(({ id }) => id === mention.id) === index)
}

/** Why someone is a good person to ask: what they own, first of all in this run, or what they do. Empty when nobody knows. */
export function describeSomeone(
  { id, owns, job, group }: Someone,
  run?: Pick<RunDetails, "author"> & { changes: readonly { title: string }[] }
): string {
  if (run?.author?.id === id) {
    return "Made this run"
  }

  const here = (owns ?? []).filter((name) => run?.changes.some(({ title }) => title === name))
  const [first, ...others] = here.length > 0 ? here : (owns ?? [])

  if (first) {
    return others.length > 0 ? `Owns ${first} and ${others.length} more` : `Owns ${first}`
  }

  return describeJob({ job, group }) || (owns ? "Owns no components" : "")
}

export function describeJob({ job, group }: Pick<Someone, "group" | "job">): string {
  return [job, group].filter(Boolean).join(", ")
}
