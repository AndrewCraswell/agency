import { createServer } from "node:http"
import { expect, it, onTestFinished } from "vite-plus/test"
import { githubHost } from "./host.ts"

/** Stands in for GitHub, and answers about `ada/shop` with what the test says. */
async function askAbout({ status = 200, body = "" }: { status?: number; body?: string }) {
  const server = createServer(({ url, headers }, response) => {
    const isKnown = url === "/repos/ada/shop" && headers.authorization === "Bearer token-of-ada"
    response.writeHead(isKnown ? status : 404).end(isKnown ? body : JSON.stringify({ message: "Not Found" }))
  })

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  onTestFinished(() => void server.close())

  const address = server.address()

  if (!(address instanceof Object)) {
    throw new Error("Expected a listening TCP server")
  }

  const host = githubHost({ apiUrl: `http://127.0.0.1:${address.port}` })

  return (token: string, id?: string) => host.readAccess(token, { path: "ada/shop", id })
}

it("tells who can push to the repository, and who can only see it", async () => {
  const readOwned = await askAbout({ body: JSON.stringify({ permissions: { pull: true, push: true }, private: true }) })

  const readShared = await askAbout({
    body: JSON.stringify({ permissions: { pull: true, push: false }, private: false })
  })

  expect(await readOwned("token-of-ada")).toEqual({ canRead: true, canPush: true, isPrivate: true })
  expect(await readShared("token-of-ada")).toEqual({ canRead: true, canPush: false, isPrivate: false })
  expect(await readOwned("token-of-eve")).toEqual({ canRead: false, canPush: false, isPrivate: false })
})

it("lets nobody push, and calls nothing private, when GitHub doesn't say so", async () => {
  const readAccess = await askAbout({ body: JSON.stringify({ full_name: "ada/shop" }) })

  expect(await readAccess("token-of-ada")).toEqual({ canRead: true, canPush: false, isPrivate: false })
})

it("lets nobody in who has taken over the repository's old name", async () => {
  const readAccess = await askAbout({ body: JSON.stringify({ id: 7, permissions: { push: true }, private: true }) })

  expect(await readAccess("token-of-ada", "7")).toEqual({ canRead: true, canPush: true, isPrivate: true })
  expect(await readAccess("token-of-ada", "1")).toEqual({ canRead: false, canPush: false, isPrivate: false })

  const readUnknown = await askAbout({ body: JSON.stringify({ permissions: { push: true } }) })

  expect(await readUnknown("token-of-ada", "7")).toMatchObject({ canRead: false, canPush: false })
})

it("says when GitHub doesn't take the token any more", async () => {
  const readAccess = await askAbout({ status: 401, body: JSON.stringify({ message: "Bad credentials" }) })

  expect(await readAccess("token-of-ada")).toBe("expired")
})

it.each([429, 500, 503])("doesn't decide anything when GitHub answers with %i", async (status) => {
  const readAccess = await askAbout({ status, body: "Unavailable" })

  expect(await readAccess("token-of-ada")).toBeNull()
})
