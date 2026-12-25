import { describe, expect, it } from "vite-plus/test"
import type { PackageManager } from "../contracts/packageManager.ts"

/** Checks the promises that every package manager makes. */
export function testPackageManager(name: string, packageManager: PackageManager): void {
  describe(`${name} as a package manager`, () => {
    it("runs a project binary with its arguments unchanged and in order", () => {
      const binaryArgs = ["build", "--output-dir", "C:\\My Project\\out"]
      const { command, args } = packageManager.commandFor("storybook", binaryArgs)

      expect(command).not.toBe("")
      expect(args.slice(-3)).toEqual(binaryArgs)
      expect([command, ...args]).toContain("storybook")
    })
  })
}
