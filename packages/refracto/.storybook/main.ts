import { defineMain } from "@buildkitgg/storybook-config/main"

export default defineMain({
  stories: ["../src/web/**/*.stories.tsx"],
  staticDirs: ["../demo/public"]
})
