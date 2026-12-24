import { Button } from "@fluentui/react-components"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { withSpace } from "../../../testing/withSpace.tsx"
import { PictureFan } from "../PictureFan/PictureFan.tsx"
import { StatusIcon } from "../StatusIcon/StatusIcon.tsx"
import { Placeholder } from "./Placeholder.tsx"

const meta = {
  title: "Shared/Placeholder",
  component: Placeholder,
  args: {
    picture: <PictureFan names={["tabs", "card", "dropdown"]} badge={<StatusIcon status="passed" />} />,
    title: "Nothing changed",
    children: "Every story looks the same as on main.",
    actions: (
      <>
        <Button appearance="primary">Back to runs</Button>
        <Button>Open the library</Button>
      </>
    )
  }
} satisfies Meta<typeof Placeholder>

export default meta

type Story = StoryObj<typeof meta>

/** The width of a phone, where the pictures have to shrink. */
export const Narrow: Story = { decorators: [withSpace({ width: 390, padding: 0 })] }
