import type { Meta, StoryObj } from "@storybook/react-vite"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { drawComments, type CommentOnScreen, type CommentsView } from "./drawComments.ts"
import { Terminal } from "./Terminal.tsx"

/** Shows what `refracto comments` prints in a terminal. */
interface CommentsProps extends Partial<CommentsView> {
  terminal: TerminalType
}

const run = "--run 2026-03-02T10-00-00-5123-1Z"

const message = { isNew: false, isEdited: false, pictures: 0, reactions: [] }

const aboutLabel: CommentOnScreen = {
  about: "input--error",
  details: ["light-desktop", "at 24,16"],
  marks: [{ label: "Blocks approval", tone: "failed" }],
  messages: [
    {
      ...message,
      number: "1",
      author: "Lydia Bauer",
      age: "2 hours ago",
      lines: ["The label is too close to the border now. Can we keep the 12 pixels that every other input has?"],
      reactions: [{ emoji: "👍", count: 2 }]
    },
    {
      ...message,
      number: "1.1",
      author: "Alex Kim",
      age: "20 minutes ago",
      isNew: true,
      isEdited: true,
      lines: ["Fixed in the last commit, @Lydia Bauer."],
      pictures: 1
    }
  ]
}

const note: CommentOnScreen = {
  about: "The whole run",
  details: [],
  marks: [{ label: "Approved", tone: "good" }],
  messages: [{ ...message, number: "2", author: "Mona Kane", age: "1 hour ago", lines: ["The buttons look great."] }]
}

const view: CommentsView = {
  origin: {
    title: "Refresh dialog and buttons",
    details: ["user/lydia/dialog-buttons", "Lydia Bauer"],
    age: "3 hours ago"
  },
  done: null,
  comments: [aboutLabel, note],
  notes: ["3 resolved comments left out."],
  next: [
    { command: `refracto comments reply 1 "<text>" ${run}`, reason: "Answer" },
    { command: `refracto comments --all ${run}`, reason: "See the resolved ones" }
  ]
}

const meta = {
  title: "Screens/Comments",
  args: { terminal: { ...fullTerminal, rows: 24 } },
  render: ({ terminal, ...changes }) => (
    <Terminal text={drawComments({ ...view, ...changes }, terminal)} terminal={terminal} />
  )
} satisfies Meta<CommentsProps>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Light: Story = { args: { terminal: { ...otherTerminals.light, rows: 24 } } }

export const OnlyLetters: Story = { args: { terminal: { ...otherTerminals.onlyLetters, rows: 24 } } }

export const NarrowWindow: Story = { args: { terminal: { ...otherTerminals.narrow, rows: 38 } } }

export const Resolved: Story = {
  args: {
    terminal: { ...fullTerminal, rows: 16 },
    done: "Resolved 1 comment",
    comments: [{ ...aboutLabel, marks: [{ label: "Resolved by Alex Kim", tone: "good" }] }],
    notes: [],
    next: []
  }
}

export const Deleted: Story = {
  args: {
    terminal: { ...fullTerminal, rows: 18 },
    done: "Deleted the comment",
    comments: [
      {
        ...aboutLabel,
        messages: aboutLabel.messages.map((one, index) => (index === 0 ? { ...one, lines: null, reactions: [] } : one))
      }
    ],
    notes: ["You can bring it back for 10 minutes."],
    next: [
      {
        command: `refracto comments delete 01KDWPVNG0FC2NA61FFYRVF22C/01KDWPVNG0YVQ713KEAEW30K7D --undo ${run}`,
        reason: ""
      }
    ]
  }
}

export const FromAnEarlierRun: Story = {
  args: {
    terminal: { ...fullTerminal, rows: 14 },
    comments: [
      { ...note, marks: [{ label: "Not in this run", tone: "changed" }], messages: aboutLabel.messages.slice(0, 1) }
    ],
    notes: [],
    next: [{ command: `refracto comments reply 1 "<text>" ${run}`, reason: "Answer" }]
  }
}

export const NoneYet: Story = {
  args: {
    terminal: { ...fullTerminal, rows: 9 },
    comments: [],
    notes: ["No comments yet."],
    next: [{ command: `refracto comments add "<text>" ${run}`, reason: "Say something about dialog-buttons" }]
  }
}
