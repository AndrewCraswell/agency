import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    maxWorkers: 4,
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts", "src/contract-tests/**"]
    },
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "node",
          include: ["src/**/*.test.ts"],
          exclude: ["src/**/*.browser.test.ts"]
        }
      },
      {
        extends: true,
        test: {
          name: "browser",
          environment: "node",
          include: ["src/**/*.browser.test.ts"],
          testTimeout: 60_000
        }
      }
    ]
  }
})
