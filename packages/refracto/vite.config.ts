import { fileURLToPath } from "node:url"
import babel from "@rolldown/plugin-babel"
import react, { reactCompilerPreset } from "@vitejs/plugin-react"
import { defineConfig } from "vite-plus"
import { serveDemo } from "./demo/serveDemo.ts"

const inPackage = (path: string) => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig(({ command }) => ({
  root: inPackage("src/web"),
  // The demo's pictures are for development only, so they stay out of the build.
  publicDir: inPackage(command === "serve" ? "demo/public" : "src/web/public"),
  plugins: [react(), babel({ presets: [reactCompilerPreset({ target: "19" })] }), serveDemo()],
  build: { emptyOutDir: true, outDir: inPackage("dist/web") },
  server: { host: "localhost", port: 6118, strictPort: true }
}))
