import type { Meta, StoryObj } from "@storybook/react-vite"
import type { Picture } from "../../../../review/model.ts"
import { preferences } from "../../../shared/state/preferences.ts"
import { withChange } from "../../../testing/sources.ts"
import { RunPage } from "./RunPage.tsx"

const CARD_ON_DARK = { width: 308, height: 218, scale: 2, background: "#292929" }

/** The demo's card on a dark page. It ignores the day it was updated, as in light. */
const after: Picture = {
  ...CARD_ON_DARK,
  url: "/pictures/card-elevated--dark-d--compared.png",
  ignored: [[85, 167, 52, 16]]
}

const before: Picture = { ...after, url: "/pictures/card-elevated--color--dark-d--compared.png" }

/** Adds the dark mode, with these pictures to compare. The card's title is white in both, so only the line below it differs. */
const withDarkMode = (compared: { after: Picture; before: Picture }) =>
  withChange("card--elevated", ({ shots }) => ({
    shots: [
      ...shots,
      ...shots.map((shot) => ({
        ...shot,
        id: "dark-d",
        modeId: "dark-d",
        label: "Dark, 1280 × 800",
        after: { ...CARD_ON_DARK, url: "/pictures/card-elevated--dark-d.png" },
        before: { ...CARD_ON_DARK, url: compared.before.url },
        compared,
        percent: 0.28,
        areas: shot.areas.slice(1),
        styles: [{ property: "Text color", from: "#adadad", to: "#ffffff", part: null }]
      }))
    ]
  }))

const LIGHT = "/runs/1043/card--elevated"
const DARK = `${LIGHT}?mode=dark-d`

const meta = {
  title: "Pages/Run with ignored areas",
  component: RunPage,
  parameters: { url: LIGHT, source: withDarkMode({ after, before }) }
} satisfies Meta<typeof RunPage>

export default meta

type Story = StoryObj<typeof meta>

export const SideBySide: Story = {}

export const Slider: Story = {
  parameters: { url: DARK },
  beforeEach: () => preferences.set("opensIn", "slider")
}

export const Overlay: Story = { beforeEach: () => preferences.set("opensIn", "overlay") }

export const Difference: Story = {
  parameters: { url: DARK },
  beforeEach: () => preferences.set("opensIn", "difference")
}

const LONGER_PAGE = { width: 308, height: 384 }

/** A list that got longer, so the page did too. Without the list, the picture is as large as the window. */
export const BelowThePicture: Story = {
  parameters: {
    url: DARK,
    source: withDarkMode({
      after: { ...after, ignored: [[24, 204, 260, 180]], page: LONGER_PAGE },
      before: { ...before, ignored: [[24, 204, 260, 90]], page: LONGER_PAGE }
    })
  }
}
