import { describe, expect, it } from "vite-plus/test"
import type { StorybookBuilder } from "../contracts/storybookBuilder.ts"

/** Checks the promises that every Storybook builder makes. */
export function testStorybookBuilder(name: string, builder: StorybookBuilder): void {
  describe(`${name} as a Storybook builder`, () => {
    it("builds into the folder it is given", async () => {
      const calls: { binary: string; args: readonly string[] }[] = []
      await builder.build({
        projectDir: "/project",
        outputDir: "/out/storybook",
        run: async (binary, args) => {
          calls.push({ binary, args })
        }
      })

      expect(calls.flatMap(({ args }) => args)).toContain("/out/storybook")
      expect(builder.builderPackages.length).toBeGreaterThan(0)
    })

    it("fails when the build fails", async () => {
      const failingBuild = builder.build({
        projectDir: "/project",
        outputDir: "/out/storybook",
        run: () => Promise.reject(new Error("Build failed."))
      })

      await expect(failingBuild).rejects.toThrow("Build failed.")
    })
  })
}
