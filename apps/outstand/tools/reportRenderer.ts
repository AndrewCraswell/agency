import { Buffer } from "node:buffer"
import { readFile } from "node:fs/promises"
import type { Plugin } from "vite"
import { clientCopySchema } from "../src/domain/clientCopy.ts"

async function font(weight: number) {
  const file = await readFile(new URL("../public/fonts/Inter-" + weight + ".ttf", import.meta.url))

  return "data:font/ttf;base64," + file.toString("base64")
}

// React PDF compiles Yoga at runtime. The development Worker delegates that step to the local Node process.
export function reportRenderer(): Plugin {
  const token = crypto.randomUUID()

  return {
    name: "outstand-report-renderer",
    apply: "serve",
    enforce: "pre",
    configEnvironment(name) {
      if (name === "ssr") {
        return { define: { __REPORT_RENDER_TOKEN__: JSON.stringify(token) } }
      }
    },
    configureServer(server) {
      server.middlewares.use("/dev/report.pdf", async (req, res) => {
        res.setHeader("Cache-Control", "no-store")

        if (
          req.method !== "POST" ||
          req.socket.remoteAddress !== "127.0.0.1" ||
          req.headers["x-outstand-render"] !== token
        ) {
          res.writeHead(403).end()

          return
        }

        try {
          const chunks: Buffer[] = []
          let size = 0

          for await (const chunk of req) {
            size += chunk.length

            if (size > 1_000_000) {
              res.writeHead(413).end()

              return
            }

            chunks.push(chunk)
          }

          const data = clientCopySchema.parse(JSON.parse(Buffer.concat(chunks).toString()))
          const { reportPdf } = await import("../src/reports/reportPdf.tsx")
          const blob = await reportPdf(data, { regular: await font(400), bold: await font(700) })
          res.writeHead(200, { "Content-Type": "application/pdf" }).end(Buffer.from(await blob.arrayBuffer()))
        } catch {
          res.writeHead(500).end()
        }
      })
    }
  }
}
