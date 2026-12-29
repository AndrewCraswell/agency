import type { Meta, StoryObj } from "@storybook/react-vite"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { drawNotifications, type NotificationsView } from "./drawNotifications.ts"
import { Terminal } from "./Terminal.tsx"

/** Shows what `refracto notifications` prints in a terminal. */
interface NotificationsProps extends Partial<NotificationsView> {
  terminal: TerminalType
}

const view: NotificationsView = {
  unread: 2,
  notifications: [
    {
      name: "3f2a1c",
      event: "Kat Larsson mentioned you",
      age: "4 minutes ago",
      isNew: true,
      text: "It fits on a phone too. Is blue right here, @Ada Kowalski?",
      details: ["Dialog default", "Contoso design system"]
    },
    {
      name: "3f29e0",
      event: "Mona Kane asked you to review",
      age: "1 hour ago",
      isNew: true,
      text: "Keep focus inside overlays",
      details: ["3 stories", "Contoso design system"]
    },
    {
      name: "3e81b7",
      event: "Lydia Bauer replied to you",
      age: "1 day ago",
      isNew: false,
      text: "Every size gets the same corners now, and the small one keeps its padding. I also checked it next to the inputs.",
      details: ["Button primary", "Contoso web UI"]
    },
    {
      name: "3e80f2",
      event: "Kat Larsson resolved your comment",
      age: "2 days ago",
      isNew: false,
      text: null,
      details: ["Popover open", "Contoso design system"]
    }
  ],
  next: [
    { command: "refracto notifications open 3f2a1c", reason: "Answer in the browser" },
    { command: "refracto notifications read --all", reason: "Mark everything as read" },
    { command: "refracto notifications --limit 20", reason: "See older ones" }
  ]
}

/** Titles, comments, and names as long as many teams write them. */
const long: Partial<NotificationsView> = {
  notifications: [
    {
      ...view.notifications[0]!,
      text: "The buttons fit next to each other on my phone now, but the longer German labels still wrap to a second line. Can we put the main button on top there, @Ada Kowalski? It would also match what the booking team does in its own dialogs.",
      details: [
        "Dialog with a long description, two buttons, and a link to the terms of use",
        "Contoso design system for the web and the mobile apps"
      ]
    },
    {
      ...view.notifications[1]!,
      text: "Keep focus inside dialogs and menus when someone closes the one on top",
      details: ["18 stories", "Contoso design system for the web and the mobile apps"]
    }
  ]
}

const meta = {
  title: "Screens/Notifications",
  args: { terminal: { ...fullTerminal, rows: 27 } },
  render: ({ terminal, ...changes }) => (
    <Terminal text={drawNotifications({ ...view, ...changes }, terminal)} terminal={terminal} />
  )
} satisfies Meta<NotificationsProps>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Light: Story = { args: { terminal: { ...otherTerminals.light, rows: 27 } } }

export const OnlyLetters: Story = { args: { terminal: { ...otherTerminals.onlyLetters, rows: 27 } } }

export const NarrowWindow: Story = { args: { terminal: { ...otherTerminals.narrow, rows: 42 } } }

export const LongTexts: Story = { args: { ...long, terminal: { ...fullTerminal, rows: 20 } } }

export const LongTextsInNarrowWindow: Story = { args: { ...long, terminal: { ...otherTerminals.narrow, rows: 34 } } }

export const NothingYet: Story = {
  args: { terminal: { ...fullTerminal, rows: 7 }, unread: 0, notifications: [], next: [] }
}
