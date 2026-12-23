import type { Mention, RunDetails, Someone } from "../../../../review/model.ts"

/** A stretch of plain words, or the name of someone who is mentioned. */
export type TextPart = { text: string; mention: Mention | null }

/** Splits a message into its words and the names in it. Two people with the same name are told apart by their order. */
export function splitMentions(text: string, mentions: readonly Mention[]): TextPart[] {
  const names = [...new Set(mentions.map(({ name }) => name))].sort((one, other) => other.length - one.length)

  if (names.length === 0) {
    return [{ text, mention: null }]
  }

  const seen = new Map<string, number>()

  return text.split(new RegExp(`(@(?:${names.map(escapePattern).join("|")}))`)).flatMap((part, index): TextPart[] => {
    if (index % 2 === 0) {
      return part ? [{ text: part, mention: null }] : []
    }

    const name = part.slice(1)
    const same = mentions.filter((mention) => mention.name === name)
    const position = seen.get(name) ?? 0
    seen.set(name, position + 1)

    return [{ text: part, mention: same[Math.min(position, same.length - 1)] ?? null }]
  })
}

function escapePattern(text: string): string {
  return text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)
}

/** The mentions whose names are still in a text that someone kept editing. */
export function keepMentioned(text: string, mentions: readonly Mention[]): Mention[] {
  return [...new Set(splitMentions(text, mentions).flatMap(({ mention }) => (mention ? [mention] : [])))]
}

/** Why someone is a good person to ask: what they own, first of all in this run, or what they do. */
export function describeSomeone(
  { id, owns, job, group }: Someone,
  run?: Pick<RunDetails, "author" | "changes">
): string {
  if (run?.author?.id === id) {
    return "Made this run"
  }

  const here = owns.filter((name) => run?.changes.some(({ title }) => title === name))
  const [first, ...others] = here.length > 0 ? here : owns

  if (first) {
    return others.length > 0 ? `Owns ${first} and ${others.length} more` : `Owns ${first}`
  }

  return describeJob({ job, group }) || "Owns no components"
}

export function describeJob({ job, group }: Pick<Someone, "group" | "job">): string {
  return [job, group].filter(Boolean).join(", ")
}
