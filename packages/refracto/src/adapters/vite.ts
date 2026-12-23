import type { StorybookBuilder } from "../contracts/storybookBuilder.ts"
import { fingerprintViteBuild } from "./viteBuild.ts"

/** Builds a Storybook that uses Vite. */
export function vite(): StorybookBuilder {
  return {
    name: "vite",
    builderPackages: ["@storybook/builder-vite"],
    build: ({ outputDir, run }) => run("storybook", ["build", "--output-dir", outputDir]),
    fingerprintStories: fingerprintViteBuild
  }
}
