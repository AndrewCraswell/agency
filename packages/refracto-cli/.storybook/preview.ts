import { definePreview } from "@buildkitgg/storybook-config/preview"
import type { Preview } from "@storybook/react-vite"

const preview: Preview = definePreview({
  parameters: { layout: "fullscreen" }
})

export default preview
