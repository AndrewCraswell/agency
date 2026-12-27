import { bindings, defineConfig, triggers } from "cf/config"

export default defineConfig({
  worker: {
    name: "refracto",
    entrypoint: "../refracto-cloudflare/src/worker.ts",
    compatibilityDate: "2026-12-01",
    compatibilityFlags: ["nodejs_compat"],
    domains: ["app.refracto.dev"],
    // Every Storybook has an address of its own, on another site than the dashboard.
    triggers: [triggers.fetch({ pattern: "*.refracto.page/*", zone: "refracto.page" })],
    workersDev: false,
    previewUrls: false,
    // Near GitHub. From Seattle, a third of the requests to it got no answer.
    placement: { region: "aws:us-east-1" },
    assets: { notFoundHandling: "single-page-application", runWorkerFirst: true },
    observability: { enabled: true },
    env: {
      BUCKET: bindings.r2({ name: "refracto" }),
      ASSETS: bindings.assets(),
      ADDRESS: bindings.text("https://app.refracto.dev"),
      STORYBOOK_ADDRESS: bindings.text("https://*.refracto.page"),
      ORGANIZATION: bindings.text("betterapps"),
      PROJECT_ID: bindings.text("refracto"),
      PROJECT: bindings.text("@better-apps/refracto"),
      REPOSITORY: bindings.text("AndrewCraswell/agency"),
      FOLDER: bindings.text("packages/refracto"),
      GITHUB_CLIENT_ID: bindings.secret(),
      GITHUB_CLIENT_SECRET: bindings.secret(),
      SIGN_IN_SECRET: bindings.secret()
    }
  }
})
