import { FetchInterceptor } from "@mswjs/interceptors/fetch"
import { XMLHttpRequestInterceptor } from "@mswjs/interceptors/XMLHttpRequest"
import { http } from "msw"
import { defineNetwork, InterceptorSource } from "msw/experimental"
import { handleReviewRequest } from "../src/review/handleRequest.ts"
import type { ReviewSource } from "../src/review/source.ts"
import type { SignInAnswers } from "../src/review/withoutSignIn.ts"

export const network = defineNetwork({
  // @ts-expect-error MSW's experimental constructor uses an invariant HTTP/WebSocket event union for HTTP interceptors.
  sources: [new InterceptorSource({ interceptors: [new FetchInterceptor(), new XMLHttpRequestInterceptor()] })],
  handlers: []
})

/** Answers the app's requests the way its server does, from the given project. */
export function serve(source: ReviewSource, signIn: SignInAnswers) {
  network.resetHandlers(
    http.all("*/api/*", ({ request }) => handleReviewRequest(source, request)),
    http.all("*/auth/*", ({ request }) => signIn(request))
  )
}
