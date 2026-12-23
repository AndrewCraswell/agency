import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    coverage: { provider: "v8", include: ["src/**/*.ts"], exclude: ["src/**/*.test.ts"] },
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
          // The first test may have to build the image.
          testTimeout: 300_000,
          // Closing a browser can take longer than Vitest's 10 seconds on a busy computer.
          hookTimeout: 60_000
        }
      }
    ]
  }
})
