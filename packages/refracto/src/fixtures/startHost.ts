import { createServer, type IncomingMessage, type OutgoingHttpHeaders } from "node:http"
import { onTestFinished } from "vite-plus/test"

interface HostAnswer {
  headers?: OutgoingHttpHeaders
  body?: string
  status?: number
}

/** Starts another website for one test, which answers each request with what `answer` returns. Returns its address. */
export async function startHost(
  answer: (request: IncomingMessage) => HostAnswer | Promise<HostAnswer>
): Promise<string> {
  const server = createServer(async (request, response) => {
    const { headers = {}, body = "", status = 200 } = await answer(request)
    response.writeHead(status, headers).end(body)
  })

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve)
  })
  onTestFinished(() => {
    server.close()
    server.closeAllConnections()
  })

  const address = server.address()

  if (!(address instanceof Object)) {
    throw new Error("Expected a listening TCP server")
  }

  return `http://127.0.0.1:${address.port}/`
}
