import type { Meta, StoryObj } from "@storybook/react-vite"
import { reviewRun } from "../../../testing/samples.ts"
import { withSpace } from "../../../testing/withSpace.tsx"
import { sheetsOf } from "../PictureSheet/PictureSheet.tsx"
import { PictureSpread } from "./PictureSpread.tsx"

const meta = {
  title: "Shared/PictureSpread",
  component: PictureSpread,
  args: {
    sheets: sheetsOf(reviewRun.changes),
    places: [
      { left: "50%", top: "58%", width: 170, height: 110, rotation: 0 },
      { left: "30%", top: "40%", width: 130, height: 84, rotation: -6 },
      { left: "70%", top: "40%", width: 130, height: 84, rotation: 6 }
    ]
  },
  decorators: [withSpace({ position: "relative", width: 400, height: 240 })]
} satisfies Meta<typeof PictureSpread>

export default meta

type Story = StoryObj<typeof meta>

export const ThreePictures: Story = {}

export const OnePicture: Story = { args: { sheets: sheetsOf(reviewRun.changes.slice(0, 1)) } }
