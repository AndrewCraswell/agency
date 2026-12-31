import { cloudflare } from "@cloudflare/vite-plugin"
import tailwindcss from "@tailwindcss/vite"
import { tanstackStart } from "@tanstack/react-start/plugin/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite-plus"
import { inspection } from "./tools/inspection.ts"
import { reportRenderer } from "./tools/reportRenderer.ts"

const include = [
  "@buildkitgg/shadcn/accordion",
  "@buildkitgg/shadcn/alert",
  "@buildkitgg/shadcn/avatar",
  "@buildkitgg/shadcn/badge",
  "@buildkitgg/shadcn/button",
  "@buildkitgg/shadcn/card",
  "@buildkitgg/shadcn/chart",
  "@buildkitgg/shadcn/checkbox",
  "@buildkitgg/shadcn/command",
  "@buildkitgg/shadcn/popover",
  "@buildkitgg/shadcn/dropdown-menu",
  "@buildkitgg/shadcn/empty",
  "@buildkitgg/shadcn/input",
  "@buildkitgg/shadcn/kbd",
  "@buildkitgg/shadcn/label",
  "@buildkitgg/shadcn/native-select",
  "@buildkitgg/shadcn/progress",
  "@buildkitgg/shadcn/scroll-area",
  "@buildkitgg/shadcn/separator",
  "@buildkitgg/shadcn/sheet",
  "@buildkitgg/shadcn/sidebar",
  "@buildkitgg/shadcn/skeleton",
  "@buildkitgg/shadcn/switch",
  "@buildkitgg/shadcn/table",
  "@buildkitgg/shadcn/tabs",
  "@buildkitgg/shadcn/textarea",
  "recharts",
  "react",
  "react-dom",
  "@buildkitgg/shadcn/dialog",
  "@buildkitgg/shadcn/toast",
  "@buildkitgg/shadcn/toggle-group",
  "zod",
  "@buildkitgg/shadcn-modals-manager",
  "@buildkitgg/shadcn-theme",
  "@buildkitgg/shadcn-alerts-manager",
  "@buildkitgg/react-preferences",
  "lucide-react",
  "better-auth/react"
]

export default defineConfig({
  resolve: { dedupe: ["react", "react-dom", "@base-ui/react", "@buildkitgg/shadcn"] },
  optimizeDeps: {
    include: [...include, "@react-pdf/renderer", "@drizzle-lab/visualizer", "drizzle-orm", "drizzle-orm/sqlite-core"]
  },
  environments: {
    ssr: {
      optimizeDeps: {
        include: [
          ...include,
          "better-auth",
          "better-auth/adapters/drizzle",
          "react-email",
          "drizzle-orm/d1",
          "drizzle-orm/sqlite-core"
        ]
      }
    }
  },
  plugins: [
    inspection(),
    reportRenderer(),
    {
      name: "outstand-local-publishing",
      apply: "serve",
      configureServer(server) {
        const http = server.httpServer

        if (!http) {
          return
        }

        const origin = "http://127.0.0.1:4137"
        let running = false

        const timer = setInterval(async () => {
          const address = http.address()

          if (
            running ||
            !address ||
            !(address instanceof Object) ||
            address.address !== "127.0.0.1" ||
            address.port !== 4137
          ) {
            return
          }

          running = true

          try {
            const response = await fetch(origin + "/api/local/delivery-runs", {
              method: "POST",
              headers: { Origin: origin, "X-Outstand-Local": "simulate" },
              redirect: "error",
              signal: AbortSignal.timeout(15000)
            })

            await response.body?.cancel()

            if (!response.ok) {
              server.config.logger.warn("Local publishing returned " + response.status)
            }
          } catch {
            if (http.listening) {
              server.config.logger.warn("Local publishing tick failed")
            }
          } finally {
            running = false
          }
        }, 15000)

        timer.unref()
        http.once("close", () => clearInterval(timer))
      }
    },
    tailwindcss(),
    cloudflare({ persistState: { path: ".cloudflare/sandbox" }, viteEnvironment: { name: "ssr" } }),
    tanstackStart(),
    react()
  ],
  server: { host: "127.0.0.1", port: 4137, strictPort: true }
})
