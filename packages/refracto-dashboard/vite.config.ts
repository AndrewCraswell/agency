import { cloudflare } from "@cloudflare/vite-plugin"
import { defineConfig } from "vite-plus"

export default defineConfig({
  // The built review app.
  publicDir: "../refracto/dist/web",
  plugins: [cloudflare()]
})
