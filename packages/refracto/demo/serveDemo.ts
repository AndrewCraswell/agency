import type { Plugin } from "vite"
import { answerReviewRequest } from "../src/review/nodeListener.ts"
import { createDemoSource } from "./createDemoSource.ts"

/** Answers the review app's requests with the demo project while someone works on the app. */
export function serveDemo(): Plugin {
  return {
    name: "refracto-demo",
    configureServer(server) {
      const source = createDemoSource()
      server.middlewares.use((request, response, next) => {
        if (request.url?.startsWith("/api/")) {
          void answerReviewRequest(source, request, response).catch(() => response.destroy())
        } else {
          next()
        }
      })
    }
  }
}
