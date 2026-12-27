import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test"
import { CAPTURE_SERVICE, isCaptureService } from "./captureService.ts"

const send = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.stubGlobal("fetch", send)
  send.mockResolvedValue(new Response("Who are you?", { status: 401, headers: CAPTURE_SERVICE }))
})

afterEach(() => {
  vi.unstubAllGlobals()
  send.mockReset()
})

it("recognizes a farm, whatever comes after its address", async () => {
  expect(await isCaptureService("https://farm.example.com/some/page?key=1")).toBe(true)
  expect(send.mock.calls.map(([address]) => address)).toEqual(["https://farm.example.com"])
})

it("doesn't take another website for a farm", async () => {
  send.mockResolvedValue(new Response("Sign in", { status: 401 }))

  expect(await isCaptureService("https://example.com")).toBe(false)
})

it("doesn't follow an address to another place", async () => {
  await isCaptureService("https://farm.example.com")

  expect(send.mock.calls[0]![1]).toMatchObject({ redirect: "manual" })
})

it("finds nothing where nobody answers", async () => {
  send.mockRejectedValue(new TypeError("fetch failed"))

  expect(await isCaptureService("https://nowhere.example.com")).toBe(false)
})

it.each([
  "",
  "farm.example.com",
  "http://farm.example.com",
  "file:///etc/passwd",
  "https://localhost",
  "https://farm.localhost.",
  "https://intranet",
  "https://farm.internal:8443",
  "https://127.0.0.1",
  "https://2130706433",
  "https://192.168.1.10",
  "https://169.254.169.254/latest",
  "https://[::1]",
  "https://[fd00::1]"
])("sends nothing to %j", async (address) => {
  expect(await isCaptureService(address)).toBe(false)
  expect(send).not.toHaveBeenCalled()
})
