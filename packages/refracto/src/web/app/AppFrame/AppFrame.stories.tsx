import type { Meta, StoryObj } from "@storybook/react-vite"
import { screen } from "storybook/test"
import { createDemoSource } from "../../../../demo/createDemoSource.ts"
import type { SearchKind } from "../../../review/model.ts"
import { search } from "../../../review/search/search.ts"
import { projectKeyOf, useRecentlyOpened, type OpenedResult } from "../../shared/state/recentlyOpened.ts"
import { failsToAnswer, neverAnswers, withLongNames } from "../../testing/sources.ts"
import { AppFrame } from "./AppFrame.tsx"

const meta = {
  title: "App/AppFrame",
  component: AppFrame,
  parameters: { url: "/library" }
} satisfies Meta<typeof AppFrame>

export default meta

type Story = StoryObj<typeof meta>

type Play = NonNullable<Story["play"]>

/** Types into the search, and waits until something shows. */
const searchFor =
  (text: string, { kind, shows }: { kind?: string; shows: () => Promise<HTMLElement> }): Play =>
  async ({ canvas, userEvent }) => {
    const box = await canvas.findByRole("combobox", { name: "Search" })
    await userEvent.click(box)

    if (kind) {
      await userEvent.click(await screen.findByRole("button", { name: kind }))
    }

    await userEvent.type(box, text)
    await shows()
  }

/** An option starts with its name, and goes on with everything else about it. */
const findOption = (name: string) => () => screen.findByRole("option", { name: new RegExp(`^${name}`) })

export const LibraryOpen: Story = {}

export const SearchOpen: Story = {
  beforeEach: async () => {
    const opened = await Promise.all([
      findFirst("projects", "air booking"),
      findFirst("teams", "booking"),
      findFirst("stories", "card elevated"),
      findFirst("stories", "dialog default"),
      findFirst("components", "dropdown")
    ])

    const project = await createDemoSource().loadProject()
    useRecentlyOpened.setState({ opened: { [projectKeyOf(project)]: opened } })
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("combobox", { name: "Search" }))
    await screen.findByRole("group", { name: "Waiting for you" })
  }
}

export const Searching: Story = { play: searchFor("but", { shows: findOption("Button Component") }) }

export const SearchingForATeam: Story = { play: searchFor("booking", { shows: findOption("Booking Team") }) }

export const SearchingForACommit: Story = {
  play: searchFor("a41f9c", { shows: findOption("Round the corners of buttons") })
}

export const OnlyProjects: Story = {
  play: searchFor("air", { kind: "Projects", shows: findOption("Contoso Air booking") })
}

export const LongNames: Story = {
  parameters: { source: withLongNames },
  play: searchFor("contoso", { kind: "Projects", shows: findOption("@contoso/web-platform-design-system-forms") })
}

export const StoriesWithLongNames: Story = {
  parameters: { source: withLongNames },
  play: searchFor("label", { shows: findOption("Primary action button") })
}

export const OnlyTeams: Story = { play: searchFor("to", { kind: "Teams", shows: findOption("Storefront") }) }

export const OnlyStories: Story = {
  play: searchFor("dialog", { kind: "Stories", shows: findOption("Dialog default") })
}

export const TypingMistake: Story = {
  play: searchFor("dropdwn", { shows: () => screen.findByText("Nothing matches “dropdwn”") })
}

export const FoundElsewhere: Story = {
  play: searchFor("dropdown", { kind: "Commits", shows: () => screen.findByText("No commits match “dropdown”") })
}

export const NothingFound: Story = {
  play: searchFor("navigation bar", { shows: () => screen.findByText("Nothing matches “navigation bar”") })
}

export const SearchLoading: Story = {
  parameters: { source: () => ({ loadSearchable: neverAnswers }) },
  play: searchFor("but", { shows: () => screen.findByLabelText("Searching") })
}

export const SearchFailed: Story = {
  parameters: { source: () => ({ loadSearchable: failsToAnswer }) },
  play: searchFor("but", { shows: () => screen.findByRole("button", { name: "Try again" }) })
}

export const Shortcuts: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Keyboard shortcuts" }))
    await screen.findByRole("dialog")
  }
}

async function findFirst(kind: SearchKind, text: string): Promise<OpenedResult> {
  const { results } = await search(createDemoSource(), { kind, text })
  const [first] = results

  if (!first || first.kind === "pullRequests" || first.kind === "commits") {
    throw new Error(`The demo has no ${kind} for “${text}”.`)
  }

  return first
}
