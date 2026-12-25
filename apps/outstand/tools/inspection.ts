import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"
import type { Plugin } from "vite"
import { routeList } from "./routes.ts"

const resolve = createRequire(import.meta.url).resolve

const files = new Map<string, [string, string | URL]>([
  ["/dev/openapi.yaml", ["application/yaml", new URL("../docs/openapi.yaml", import.meta.url)]],
  ["/dev/swagger.js", ["text/javascript", resolve("swagger-ui-dist/swagger-ui-bundle.js")]],
  ["/dev/swagger.css", ["text/css", resolve("swagger-ui-dist/swagger-ui.css")]],
  ["/dev/inspection.css", ["text/css", new URL("./inspection.css", import.meta.url)]]
])

const pages = new Map([
  ["/dev/api", "API reference"],
  ["/dev/routes", "App routes"],
  ["/dev/erd", "Database"]
])

function explorer() {
  return `<main id="swagger-ui"></main>
 <script src="/dev/swagger.js"></script>
 <script>
 SwaggerUIBundle({
   url:"/dev/openapi.yaml", dom_id:"#swagger-ui",
   supportedSubmitMethods:[], validatorUrl:null, persistAuthorization:false,
   deepLinking:true, filter:true, defaultModelsExpandDepth:0, docExpansion:"list"
 })
 </script>`
}

function page(path: string, title: string) {
  const links = Array.from(
    pages,
    ([href, label]) => `<a href="${href}" ${href === path ? 'aria-current="page"' : ""}>${label}</a>`
  ).join("")

  let content = '<main id="diagram"></main><script type="module" src="/tools/erd.tsx"></script>'

  if (path === "/dev/api") {
    content = explorer()
  } else if (path === "/dev/routes") {
    content = routeList()
  }

  return `<!doctype html><html lang="en"><head>
 <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | Outstand</title>
 ${path === "/dev/api" ? '<link rel="stylesheet" href="/dev/swagger.css">' : ""}
 <link rel="stylesheet" href="/dev/inspection.css"></head><body class="inspector">
 <header id="tools"><strong>Outstand</strong><nav aria-label="Developer tools">${links}</nav><span>Local preview</span></header>
 ${content}</body></html>`
}

export function inspection(): Plugin {
  return {
    name: "outstand-inspection",
    apply: "serve",
    enforce: "pre",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const path = new URL(req.url ?? "/", "http://localhost").pathname
        const file = files.get(path)
        const title = pages.get(path)

        if (!file && !title) {
          return next()
        }

        if (req.method !== "GET" && req.method !== "HEAD") {
          res.writeHead(405, { Allow: "GET, HEAD" }).end()

          return
        }

        res.setHeader("Cache-Control", "no-store")
        res.setHeader("Referrer-Policy", "no-referrer")
        res.setHeader("X-Content-Type-Options", "nosniff")

        try {
          if (file) {
            res.setHeader("Content-Type", file[0] + "; charset=utf-8")
            res.end(await readFile(file[1]))

            return
          }

          res.setHeader("Content-Type", "text/html; charset=utf-8")
          const html = page(path, title ?? "Outstand")

          if (path === "/dev/erd") {
            res.end(await server.transformIndexHtml(path, html))

            return
          }

          res.setHeader(
            "Content-Security-Policy",
            "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'; form-action 'none'"
          )
          res.end(html)
        } catch (error) {
          next(error)
        }
      })
    }
  }
}
