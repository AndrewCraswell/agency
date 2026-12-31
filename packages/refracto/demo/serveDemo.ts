import type { Plugin } from "vite"
import { handleReviewRequest } from "../src/review/handleRequest.ts"
import { answerRequest } from "../src/review/nodeListener.ts"
import { readProjectAddress } from "../src/web/shared/projectAddress.ts"
import { createDemoSource } from "./createDemoSource.ts"
import { ADA_ACCOUNT, createDemoSignIn } from "./demoSignIn.ts"

/** Answers the review app's requests with the demo project while someone works on the app. */
export function serveDemo(): Plugin {
  return {
    name: "refracto-demo",
    configureServer(server) {
      const source = createDemoSource({ isCrowded: server.config.mode === "crowded" })
      const signIn = createDemoSignIn(ADA_ACCOUNT)
      const readSource = (request: Request) => handleReviewRequest(source, request)
      server.middlewares.use((request, response, next) => {
        const { url = "/" } = request
        // Every project of the demo shows the same runs.
        const path = url.slice(readProjectAddress(url).length)

        if (path.startsWith("/api/")) {
          request.url = path
          void answerRequest(readSource, request, response).catch(() => response.destroy())
        } else if (url.startsWith("/auth/")) {
          void answerRequest(signIn, request, response).catch(() => response.destroy())
        } else {
          next()
        }
      })
    }
  }
}
