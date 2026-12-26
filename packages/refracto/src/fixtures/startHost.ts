import { createServer, type IncomingMessage, type OutgoingHttpHeaders } from "node:http"
import { onTestFinished } from "vite-plus/test"

/** Starts another website for one test, which answers each request with what `answer` returns. Returns its address. */
export async function startHost(
  answer: (request: IncomingMessage) => { headers?: OutgoingHttpHeaders; body?: string; status?: number }
): Promise<string> {
  const server = createServer((request, response) => {
    const { headers = {}, body = "", status = 200 } = answer(request)
    response.writeHead(status, headers).end(body)
  })

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve)
  })
  onTestFinished(() => void server.close())

  const address = server.address()

  if (!(address instanceof Object)) {
    throw new Error("Expected a listening TCP server")
  }

  return `http://127.0.0.1:${address.port}/`
}
