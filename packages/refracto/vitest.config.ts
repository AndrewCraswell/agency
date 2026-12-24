import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    maxWorkers: 4,
    // Tests run Refracto on made-up projects. On GitHub, it would take them for the pull request that is being tested.
    env: { GITHUB_ACTIONS: "" },
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.test.{ts,tsx}", "src/**/*.stories.tsx", "src/contract-tests/**", "src/web/testing/**"]
    },
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "node",
          include: ["action/**/*.test.ts", "demo/**/*.test.ts", "src/**/*.test.ts"],
          exclude: ["src/**/*.browser.test.ts"]
        }
      },
      {
        extends: true,
        test: {
          name: "browser",
          environment: "node",
          include: ["src/**/*.browser.test.ts"],
          testTimeout: 60_000,
          // As long as Playwright waits in these tests. One second is too short to load a page on a busy computer.
          expect: { poll: { timeout: 10_000 } }
        }
      }
    ]
  }
})
