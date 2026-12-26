import { Agent as HttpAgent, request as requestHttp, type IncomingMessage } from "node:http"
import { Agent as HttpsAgent, request as requestHttps } from "node:https"

interface Question {
  headers: Headers
  /** Gives up when nothing at all comes for so long, before or during the answer. A slow answer can take longer. */
  silentMs: number
}

export type Ask = (url: URL, question: Question) => Promise<Response>

/**
 * Opens a connection that nothing else uses, and a new one when a request is given up.
 *
 * Since Node 26, `fetch` sends all requests to a server over the same connection. When that gets stuck, asking again waits
 * behind the same problem until the computer has recovered the connection, which takes about 15 seconds.
 */
export function ownConnection(address: string): Ask {
  const isSecure = new URL(address).protocol === "https:"
  const agent = new (isSecure ? HttpsAgent : HttpAgent)({ keepAlive: true, maxSockets: 1 })
  const request = isSecure ? requestHttps : requestHttp

  return (url, { headers, silentMs }) =>
    new Promise((resolve, reject) => {
      const options = { agent, headers: Object.fromEntries(headers), timeout: silentMs }

      const question = request(url, options, (incoming) => {
        const status = incoming.statusCode ?? 500
        const type = incoming.headers["content-type"]

        if (status === 204) {
          // The connection is only free again once the answer has been read.
          incoming.resume()
        }

        resolve(
          new Response(status === 204 ? null : contentOf(incoming), {
            status,
            headers: type ? { "content-type": type } : {}
          })
        )
      })

      question.on("timeout", () => question.destroy(new Error(`Nothing came for ${silentMs} ms.`)))
      question.on("error", reject)
      question.end()
    })
}

/** An error on the way also becomes one for whoever reads this. */
function contentOf(incoming: IncomingMessage): ReadableStream<Uint8Array> {
  return new ReadableStream({
    async start(controller) {
      for await (const part of incoming) {
        controller.enqueue(part)
      }

      controller.close()
    }
  })
}
