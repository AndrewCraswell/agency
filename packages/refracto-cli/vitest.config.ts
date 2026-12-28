import { defineConfig } from "vite-plus"

export default defineConfig({
  test: {
    maxWorkers: 4,
    // Tests run Refracto on made-up projects. On GitHub, it would take them for the pull request that is being tested.
    env: { GITHUB_ACTIONS: "" },
    coverage: { provider: "v8", include: ["src/**/*.ts"], exclude: ["src/**/*.test.ts", "src/fixtures/**"] },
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
        test: { name: "browser", environment: "node", include: ["src/**/*.browser.test.ts"], testTimeout: 60_000 }
      }
    ]
  }
})
