import { readFile } from "node:fs/promises"
import path from "node:path"
import { CommandError } from "@better-apps/refracto/commandError"
import { readPngSize } from "@better-apps/refracto/pngSize"
import type { Mention, Picture } from "@better-apps/refracto/review/model"
import { z } from "zod"
import { askProject, type DashboardProject } from "../project/openDashboard.ts"
import { firstLine } from "../viewRun.ts"

/** The dashboard takes 8 million characters, and three bytes become four of them. */
const MOST_PICTURE_BYTES = 5_900_000

const PNG_START = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

const foundSchema = z.object({
  people: z.array(z.object({ id: z.string(), name: z.string(), email: z.string().nullable() })),
  groups: z.array(z.object({ id: z.string(), name: z.string(), memberCount: z.number() }))
})

export interface MessageFlags {
  /** The names of people and teams, with commas in between. */
  mention?: string | undefined
  /** A PNG file. */
  picture?: string | undefined
}

export interface WrittenMessage {
  text: string
  mentions: readonly Mention[]
  pictures: readonly Picture[]
}

/** Reads what someone wants to say, before anything is sent. */
export async function readMessage(
  dashboard: DashboardProject,
  text: string,
  { mention, picture }: MessageFlags
): Promise<WrittenMessage> {
  const names = mention?.split(",").flatMap((name) => name.trim() || []) ?? []

  const [mentions, pictures] = await Promise.all([
    Promise.all(names.map((name) => findMentioned(dashboard, name))),
    picture === undefined ? [] : readPicture(picture).then((read) => [read])
  ])

  // The dashboard only shows a mention where the text has the name.
  const missing = mentions.map(({ name }) => `@${name}`).filter((name) => !text.includes(name))
  const whole = [...missing, text.trim()].filter(Boolean).join(" ")

  if (whole === "" && pictures.length === 0) {
    throw new CommandError("Write something, or add a picture.", { code: "namesNeeded" })
  }

  return { text: whole, mentions, pictures }
}

async function findMentioned(dashboard: DashboardProject, name: string): Promise<Mention> {
  const isEmail = name.includes("@")
  const text = isEmail ? "" : name
  const { people, groups } = await askProject(dashboard, `people?text=${encodeURIComponent(text)}`, foundSchema)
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

async function readPicture(file: string): Promise<Picture> {
  const bytes = await readFile(path.resolve(file)).catch(() => null)

  if (!bytes) {
    throw new CommandError(`There is no file at ${file}.`, { code: "invalidOption" })
  }

  const size = bytes.subarray(0, PNG_START.length).equals(PNG_START) ? readPngSize(bytes) : null

  if (!size || size.width === 0 || size.height === 0) {
    throw new CommandError(`${file} isn't a PNG file.`, { code: "invalidOption" })
  }

  if (bytes.byteLength > MOST_PICTURE_BYTES) {
    throw new CommandError(`${file} is too large. A picture in a comment can have 5.9 MB.`, { code: "invalidOption" })
  }

  return { url: `data:image/png;base64,${bytes.toString("base64")}`, ...size, scale: 1, background: "#ffffff" }
}
