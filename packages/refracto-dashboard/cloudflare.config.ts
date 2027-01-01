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
      ...(process.env.REFRACTO_FARM && { FARM_ADDRESS: bindings.text(process.env.REFRACTO_FARM) }),
      ADDRESS: bindings.text("https://app.refracto.dev"),
      STORYBOOK_ADDRESS: bindings.text("https://*.refracto.page"),
      // Several organizations and projects. People sign in with WorkOS.
      SIGN_IN: bindings.text("workos"),
      DATABASE: bindings.d1({ name: "refracto" }),
      WORKOS_CLIENT_ID: bindings.text("client_01MATJN6AG7W02Z4HY31H1J3NG"),
      WORKOS_API_KEY: bindings.secret(),
      // In github.com/apps/refracto-dashboard.
      GITHUB_APP: bindings.text("refracto-dashboard"),
      // Links from before there were several projects don't name one, and lead to this one.
      PROJECT_ID: bindings.text("refracto"),
      GITHUB_CLIENT_ID: bindings.secret(),
      GITHUB_CLIENT_SECRET: bindings.secret(),
      SIGN_IN_SECRET: bindings.secret()
    }
  }
})
