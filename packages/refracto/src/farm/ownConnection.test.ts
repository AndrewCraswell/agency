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
  const question = { headers: new Headers({ authorization: "someone" }), silentMs: 5000 }
  const nothing = await ask(new URL("/nothing", address), question)
  const something = await ask(new URL("/something", address), question)

  expect([nothing.status, await nothing.text()]).toEqual([204, ""])
  expect([something.status, await something.text()]).toEqual([200, "for someone"])
  expect(something.headers.get("content-type")).toBe("text/plain")
  expect(new Set(ports).size).toBe(1)
})

it.for(["before", "during"])("takes a new connection when the old one gets stuck %s an answer", async (when) => {
  let isStuck = true

  const { address, ports } = await serve((_request, response) => {
    if (!isStuck) {
      response.end("an answer")
    } else if (when === "during") {
      response.writeHead(200, { "content-length": 100 }).write("half of it")
    }
  })

  const ask = ownConnection(address)
  const headers = new Headers()
  const stuck = ask(new URL(address), { headers, silentMs: 100 }).then((answer) => answer.text())
  await expect(stuck).rejects.toThrow(when === "during" ? "aborted" : "Nothing came for 100 ms.")

  isStuck = false
  const answer = await ask(new URL(address), { headers, silentMs: 5000 })

  expect(await answer.text()).toBe("an answer")
  expect(new Set(ports).size).toBe(2)
})

it("waits for a slow answer as long as something comes", async () => {
  const { address } = await serve(async (_request, response) => {
    for (const part of ["a ", "slow ", "answer"]) {
      await new Promise((resolve) => setTimeout(resolve, 150))
      response.write(part)
    }

    response.end()
  })

  const answer = await ownConnection(address)(new URL(address), { headers: new Headers(), silentMs: 350 })

  expect(await answer.text()).toBe("a slow answer")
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
  const question = { headers: new Headers(), silentMs: 5000 }
  await expect(ask(new URL(address), question)).rejects.toThrow("socket hang up")

  const answer = await ask(new URL("/begins", address), question)
  await expect(answer.text()).rejects.toThrow("aborted")
})
