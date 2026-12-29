import type { Notice } from "./model.ts"

const EVENTS: Record<Notice["kind"], string> = {
  mention: "mentioned you",
  reply: "replied to you",
  resolved: "resolved your comment",
  review: "asked you to review"
}

/** Says what happened, such as "Kat Larsson mentioned you". */
export function describeEvent({ by, kind }: { by: { name: string }; kind: Notice["kind"] }): string {
  return `${by.name} ${EVENTS[kind]}`
}
