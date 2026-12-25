import { bindings, defineConfig } from "cf/config"

export default defineConfig({
  worker: {
    name: "outstand",
    entrypoint: "./src/server.ts",
    compatibilityDate: "2026-11-01",
    compatibilityFlags: ["nodejs_compat", "fetch_redirect_error"],
    env: {
      DB: bindings.d1({ name: "outstand" }),
      BETTER_AUTH_SECRET: bindings.secret(),
      BETTER_AUTH_URL: bindings.secret(),
      MAIL_FROM: bindings.secret(),
      RESEND_API_KEY: bindings.secret(),
      ZERNIO_API_KEY: bindings.secret(),
      FIRECRAWL_API_KEY: bindings.secret()
    }
  }
})
