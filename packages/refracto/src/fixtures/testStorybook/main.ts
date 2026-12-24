/** A real Storybook with interaction tests that are hard to describe. A test builds it, so its events are Storybook's own. */
export default {
  framework: "@storybook/react-vite",
  stories: ["./*.stories.tsx"],
  core: { disableTelemetry: true }
}
