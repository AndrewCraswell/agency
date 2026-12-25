import { describe, expect, it, vi } from "vite-plus/test"
import { connectWhenReady, ContainerStoppedError, startAgain } from "./startAgain.ts"

const refused = () => Promise.reject(new Error("connect ECONNREFUSED 127.0.0.1:4567"))
const stillThere = () => Promise.resolve({ code: 0, output: "Listening on ws://127.0.0.1:4567" })
const gone = () => Promise.resolve({ code: 1, output: "No such container" })

describe("startAgain", () => {
  it("starts another container when the first one stops right away", async () => {
    const start = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new ContainerStoppedError())
      .mockResolvedValue("browser")

    await expect(startAgain(start)).resolves.toBe("browser")
    expect(start).toHaveBeenCalledTimes(2)
  })

  it("gives up after three containers", async () => {
    const start = vi.fn<() => Promise<string>>().mockRejectedValue(new ContainerStoppedError("stopped"))

    await expect(startAgain(start)).rejects.toThrow("stopped")
    expect(start).toHaveBeenCalledTimes(3)
  })

  it("doesn't repeat a problem that another container would have too", async () => {
    const start = vi.fn<() => Promise<string>>().mockRejectedValue(new Error("wrong version"))

    await expect(startAgain(start)).rejects.toThrow("wrong version")
    expect(start).toHaveBeenCalledTimes(1)
  })
})

describe("connectWhenReady", () => {
  it("waits for a container that is still starting", async () => {
    const connect = vi
      .fn<() => Promise<string>>()
      .mockImplementationOnce(refused)
      .mockImplementationOnce(refused)
      .mockResolvedValue("browser")

    await expect(connectWhenReady(connect, stillThere)).resolves.toBe("browser")
  })

  it("notices soon that the container stopped", async () => {
    const startedAt = performance.now()

    await expect(connectWhenReady(refused, gone)).rejects.toThrow(ContainerStoppedError)
    expect(performance.now() - startedAt).toBeLessThan(5000)
  })

  it("shows the container's log when the browser fails for another reason", async () => {
    const connect = () => Promise.reject(new Error("the browser crashed"))

    await expect(connectWhenReady(connect, stillThere)).rejects.toThrow(/the browser crashed\nListening on/)
  })
})
