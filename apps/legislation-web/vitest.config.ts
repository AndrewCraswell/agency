import { fileURLToPath } from "node:url"
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin"
import { vanillaExtractPlugin } from "@vanilla-extract/vite-plugin"
import { configDefaults, defineConfig } from "vite-plus"
import { playwright } from "vite-plus/test/browser-playwright"

const webTests = [
  "src/app/**/*.test.{ts,tsx}",
  "src/components/**/*.test.{ts,tsx}",
  "src/modules/{comparisons,conversations,evaluations}/**/*.test.{ts,tsx}",
  "src/modules/representatives/components/**/*.test.{ts,tsx}",
  "src/proxy.test.ts"
]

const databaseTests = [
  "**/*.integration.test.{ts,tsx,mjs}",
  "tests/database/**/*.test.{ts,tsx,mjs}",
  "src/modules/request-handling/api/subscription-repository.test.ts",
  "src/modules/request-handling/api/webhook-read-repository.test.ts"
]

const acceptanceTests = ["scripts/next-router-acceptance.test.ts", "tests/acceptance/**/*.test.{ts,tsx,mjs}"]
const nodeTests = ["scripts/webhook-verification-receiver/**/*.test.mjs"]

export default defineConfig({
  test: {
    coverage: {
      // Stories import captured data as JSON, which the coverage report can't parse.
      exclude: ["**/*.json"],
      reportsDirectory: process.env.LEGISLATION_COVERAGE_DIRECTORY ?? "coverage"
    },
    maxWorkers: process.env.VITEST_MAX_WORKERS ?? 4,
    projects: [
      {
        extends: true,
        plugins: [vanillaExtractPlugin()],
        resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
        oxc: { jsx: { runtime: "automatic" } },
        test: {
          name: "web",
          include: webTests,
          exclude: [...configDefaults.exclude, ...databaseTests, ...acceptanceTests],
          sequence: { groupOrder: 0 }
        }
      },
      {
        extends: true,
        test: {
          name: "backend",
          include: ["**/*.test.{ts,tsx,mjs}"],
          exclude: [...configDefaults.exclude, ...webTests, ...databaseTests, ...acceptanceTests, ...nodeTests],
          sequence: { groupOrder: 0 }
        }
      },
      {
        extends: true,
        plugins: [storybookTest({ configDir: fileURLToPath(new URL("./.storybook", import.meta.url)) })],
        // Storybook 10 sets each story's viewport through two names that Vitest 5 dropped. Without them, it skips that
        // step silently and every story runs at phone width. Storybook 11 supports Vitest 5 and needs neither.
        resolve: { alias: { "@vitest/browser/context": "vitest/browser" } },
        define: { "globalThis.__vitest_browser__": "true" },
        test: {
          name: "storybook",
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: "chromium" }]
          },
          sequence: { groupOrder: 1 }
        }
      },
      {
        extends: true,
        test: {
          name: "database",
          include: databaseTests,
          exclude: [...configDefaults.exclude, ...acceptanceTests],
          fileParallelism: false,
          sequence: { groupOrder: 2 }
        }
      },
      {
        extends: true,
        test: {
          name: "acceptance",
          include: acceptanceTests,
          fileParallelism: false,
          sequence: { groupOrder: 3 }
        }
      }
    ]
  }
})
