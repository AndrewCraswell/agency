import { defineMain } from "@repo/storybook-config/main"

export default defineMain({
  framework: "@storybook/react-vite",
  stories: ["../src/web/**/*.stories.tsx"],
  staticDirs: ["../demo/public"]
})
