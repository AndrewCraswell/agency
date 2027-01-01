import { createServer } from "node:http"
import { isString } from "es-toolkit"

/** Serves what a web-style function answers. Returns the address. */
export async function serveMachine(answer: (request: Request) => Promise<Response>) {
  const server = createServer(async (incoming, outgoing) => {
    try {
      const chunks: Uint8Array[] = await incoming.toArray()

      const request = new Request(new URL(incoming.url ?? "/", "http://127.0.0.1"), {
        method: incoming.method,
        headers: Object.entries(incoming.headers).flatMap(([name, value]) => (value ? [[name, String(value)]] : [])),
        ...(chunks.length > 0 && { body: Buffer.concat(chunks) })
      })

      const response = await answer(request)
      outgoing.writeHead(response.status, Object.fromEntries(response.headers))

      for await (const chunk of response.body ?? []) {
        outgoing.write(chunk)
      }

      outgoing.end()
    } catch {
      outgoing.destroy()
    }
  })

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject)
    server.listen(0, "127.0.0.1", resolve)
  })

  function close() {
    server.closeAllConnections()
    server.close()
  }

  const address = server.address()

  if (!address || isString(address)) {
    throw new Error("The local farm didn't get a port.")
  }

  return { address: `http://127.0.0.1:${address.port}`, close }
}
