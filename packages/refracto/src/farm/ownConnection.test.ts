import { once } from "node:events"
import { createServer, type RequestListener } from "node:http"
import { onTestFinished, expect, it } from "vite-plus/test"
import { ownConnection } from "./ownConnection.ts"

/** Starts a server that notes over which connection each request comes, by the number of its port. */
async function serve(answer: RequestListener) {
  const ports: (number | undefined)[] = []

  const server = createServer((request, response) => {
    ports.push(request.socket.remotePort)
    answer(request, response)
  }).listen(0, "127.0.0.1")

  await once(server, "listening")

  onTestFinished(() => {
    server.closeAllConnections()
    server.close()
  })

  const place = server.address()

  if (!(place instanceof Object)) {
    throw new Error("The server has no port.")
  }

  return { address: `http://127.0.0.1:${place.port}`, ports }
}

it("asks over the same connection as long as that works", async () => {
  const { address, ports } = await serve((request, response) => {
    if (request.url === "/nothing") {
      response.writeHead(204).end()
    } else {
      response.writeHead(200, { "content-type": "text/plain" }).end(`for ${request.headers.authorization}`)
    }
  })

  const ask = ownConnection(address)
  const headers = new Headers({ authorization: "someone" })
  const nothing = await ask(new URL("/nothing", address), { headers })
  const something = await ask(new URL("/something", address), { headers })

  expect([nothing.status, await nothing.text()]).toEqual([204, ""])
  expect([something.status, await something.text()]).toEqual([200, "for someone"])
  expect(something.headers.get("content-type")).toBe("text/plain")
  expect(new Set(ports).size).toBe(1)
})

it("takes a new connection after it has given up a request", async () => {
  let isStuck = true

  const { address, ports } = await serve((_request, response) => {
    if (isStuck) {
      isStuck = false
    } else {
      response.end("an answer")
    }
  })

  const ask = ownConnection(address)
  const headers = new Headers()

  await expect(ask(new URL(address), { headers, signal: AbortSignal.timeout(100) })).rejects.toThrow("aborted")

  const answer = await ask(new URL(address), { headers })

  expect(await answer.text()).toBe("an answer")
  expect(new Set(ports).size).toBe(2)
})

it("fails when the connection breaks, before or during an answer", async () => {
  const { address } = await serve((request, response) => {
    if (request.url === "/begins") {
      response.writeHead(200, { "content-length": 100 })
      response.write("half of it", () => request.socket.destroy())
    } else {
      request.socket.destroy()
    }
  })

  const ask = ownConnection(address)
  const headers = new Headers()
  await expect(ask(new URL(address), { headers })).rejects.toThrow("socket hang up")

  const answer = await ask(new URL("/begins", address), { headers })
  await expect(answer.text()).rejects.toThrow("aborted")
})
