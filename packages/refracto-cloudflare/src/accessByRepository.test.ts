import type { RepositoryAccess } from "@better-apps/refracto/contracts/repositoryHost"
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test"
import { accessByRepository } from "./accessByRepository.ts"

const ada = { id: "ada", name: "Ada", email: "ada@example.com", token: "token-of-ada" }
const bob = { id: "bob", name: "Bob", email: "bob@example.com", token: "token-of-bob" }
const silent = { isGranted: false, status: 503, message: "Forge isn’t answering right now. Try again in a minute." }

const cannotOpen = {
  isGranted: false,
  status: 403,
  message: "You can’t see ada/shop on Forge, so you can’t open its reviews."
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

/** A host where the test decides what each token may do. `null` means that the host isn't answering. */
function openRepository() {
  const rights = new Map<string, RepositoryAccess | null>([
    [ada.token, { canRead: true, canPush: true }],
    [bob.token, { canRead: true, canPush: false }]
  ])

  const access = accessByRepository({
    host: {
      name: "Forge",
      readAccess: async (token, repository) => (repository === "ada/shop" ? (rights.get(token) ?? null) : null)
    },
    repository: "ada/shop"
  })

  return { access, rights }
}

it("lets people who can see the repository look, and only those who can push review", async () => {
  const { access } = openRepository()

  expect(await access.canOpen(bob)).toEqual({ isGranted: true })
  expect(await access.canReview(ada)).toEqual({ isGranted: true })
  expect(await access.canReview(bob)).toEqual({
    isGranted: false,
    status: 403,
    message: "Only people who can push to ada/shop can review its changes."
  })
})

it("stops reviews at once when someone loses their access, and pages after five minutes", async () => {
  const { access, rights } = openRepository()
  await access.canOpen(ada)
  await access.canOpen(bob)
  rights.set(ada.token, { canRead: false, canPush: false })
  rights.set(bob.token, { canRead: false, canPush: false })

  expect(await access.canReview(ada)).toMatchObject({ isGranted: false, status: 403 })
  // The new answer counts for pages too.
  expect(await access.canOpen(ada)).toEqual(cannotOpen)

  vi.advanceTimersByTime(5 * 60_000 - 1)
  expect(await access.canOpen(bob)).toEqual({ isGranted: true })

  vi.advanceTimersByTime(1)
  expect(await access.canOpen(bob)).toEqual(cannotOpen)
})

it("asks again after the host didn't answer, instead of locking someone out", async () => {
  const { access, rights } = openRepository()
  rights.set(ada.token, null)

  expect(await access.canOpen(ada)).toEqual(silent)
  expect(await access.canReview(ada)).toEqual(silent)

  rights.set(ada.token, { canRead: true, canPush: true })

  expect(await access.canOpen(ada)).toEqual({ isGranted: true })
})
