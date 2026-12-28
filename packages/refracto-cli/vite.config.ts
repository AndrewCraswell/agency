import { defineConfig } from "vite-plus"

export default defineConfig({
  pack: {
    entry: ["src/main.ts"],
    platform: "node",
    // Only a few small parts of Refracto are needed here. With them inside, the command line installs without the rest.
    deps: { alwaysBundle: [/^@better-apps\/refracto\//] },
    dts: false
  }
})
