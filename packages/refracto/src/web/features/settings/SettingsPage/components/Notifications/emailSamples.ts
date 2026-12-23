import type { EmailTopic, Mention, Person } from "../../../../../../review/model.ts"
import type { AvatarMark } from "../../../../../shared/components/MarkedAvatar/marks.tsx"
import { mailSamples, type Sample } from "../../settingsSamples.ts"

/** One spot of a picture that people talk about, or the pictures of a run. */
export type EmailPicture =
  | { kind: "run"; sheets: readonly Sample[] }
  | { kind: "spot"; sheet: Sample; author: string; x: number; y: number }

export interface EmailSample {
  from: string
  mark: AvatarMark
  /** What they did. It follows their name. */
  event: string
  picture: EmailPicture
  /** The kind of component in the picture, which sets the color behind it. */
  componentKind: string
  title: string
  /** Where it is. */
  place: string
  message?: { text: string; mentions: readonly Mention[] }
  action: string
}

const KAT = "Kat Larsson"
const LYDIA = "Lydia Bauer"
const MONA = "Mona Kane"

/** An example of every email, addressed to the person who reads the page. */
export function createEmailSamples(me: Person | null): Readonly<Record<EmailTopic, EmailSample>> {
  const name = me?.name ?? "you"

  return {
    mention: {
      from: KAT,
      mark: "mention",
      event: "mentioned you",
      picture: { kind: "spot", sheet: mailSamples.dialog, author: LYDIA, x: 0.9, y: 0.63 },
      componentKind: "overlays",
      title: "Dialog default",
      place: "Refresh dialog and buttons",
      message: {
        text: `It fits on a phone too. Is blue right here, @${name}?`,
        mentions: [{ id: me?.id ?? "", name, memberCount: null }]
      },
      action: "Answer"
    },
    reply: {
      from: LYDIA,
      mark: "reply",
      event: "answered you",
      picture: { kind: "spot", sheet: mailSamples.button, author: MONA, x: 0.83, y: 0.32 },
      componentKind: "actions",
      title: "Button primary",
      place: "Refresh dialog and buttons",
      message: { text: "Yes, every size gets the same corners.", mentions: [] },
      action: "Answer"
    },
    review: {
      from: MONA,
      mark: "review",
      event: "asked you to review",
      picture: {
        kind: "run",
        sheets: [mailSamples.dialogFocus, mailSamples.popoverFocus, mailSamples.menuFocus]
      },
      componentKind: "overlays",
      title: "Keep focus inside overlays",
      place: "user/mona/overlay-focus",
      action: "Start review"
    },
    outcome: {
      from: MONA,
      mark: "approved",
      event: "approved your run",
      picture: { kind: "run", sheets: [mailSamples.splitButton, mailSamples.button, mailSamples.rating] },
      componentKind: "actions",
      title: "Brighter brand blue",
      place: "brand-blue",
      action: "Open run"
    },
    resolved: {
      from: KAT,
      mark: "resolved",
      event: "resolved your comment",
      picture: { kind: "spot", sheet: mailSamples.popover, author: name, x: 0.8, y: 0.45 },
      componentKind: "overlays",
      title: "Popover open",
      place: "Rounder menus and pickers",
      message: { text: "No, the spec keeps the arrow as it is.", mentions: [] },
      action: "Open comment"
    }
  }
}
