import type { Meta, StoryObj } from "@storybook/react-vite"
import { NotFoundPage } from "./NotFoundPage.tsx"

const meta = { title: "App/NotFoundPage", component: NotFoundPage } satisfies Meta<typeof NotFoundPage>

export default meta

type Story = StoryObj<typeof meta>

export const Missing: Story = {}
