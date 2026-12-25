import { describe, expect, it } from "vite-plus/test"
import { findContainerTool, runTool, type CommandResult } from "./containerTools.ts"

/** Pretends that only the given programs are installed. The rest can't start. */
function installed(results: Record<string, CommandResult>) {
  return async (command: string) => {
    const name = Object.keys(results).find((candidate) => command.includes(candidate))

    if (!name) {
      throw new Error(`${command} isn't installed.`)
    }

    return results[name]!
  }
}

const READY: CommandResult = { code: 0, output: "" }

describe("findContainerTool", () => {
  it.each([
    ["win32", { wslc: READY, docker: READY }, "WSL"],
    ["win32", { docker: READY, podman: READY }, "Docker"],
    ["darwin", { container: READY, docker: READY }, "Apple's container tool"],
    ["linux", { docker: READY, podman: READY }, "Docker"],
    ["linux", { podman: READY }, "Podman"]
  ] as const)("on %s with %o, picks %s", async (platform, tools, expected) => {
    expect((await findContainerTool(installed(tools), platform)).name).toBe(expected)
  })

  it("skips a tool whose service isn't running", async () => {
    const run = installed({ docker: { code: 1, output: "Cannot connect to the Docker daemon.\nMore." }, podman: READY })

    expect((await findContainerTool(run, "linux")).name).toBe("Podman")
  })

  it("tries again when a tool fails to start its own virtual machine", async () => {
    const answers: CommandResult[] = [{ code: 1, output: "Unspecified error" }, READY]
    const run = async () => answers.shift()!

    expect((await findContainerTool(run, "win32")).name).toBe("WSL")
  })

  it("says how to free a tool that no longer answers", async () => {
    const run = installed({ wslc: { code: null, output: "" }, docker: { code: null, output: "" } })

    await expect(findContainerTool(run, "win32")).rejects.toThrow(
      /WSL is installed but doesn't answer\. Restart your computer\..*\nDocker is installed but doesn't answer\. Restart it/
    )
  })

  it("stops with what is wrong when no tool works, instead of using this computer's browser", async () => {
    const run = installed({ docker: { code: 1, output: "Cannot connect to the Docker daemon.\nMore." } })

    await expect(findContainerTool(run, "linux")).rejects.toThrow(
      [
        "This project takes its screenshots in a container, and nothing on this computer can run one now.",
        "Docker is installed but isn't ready: Cannot connect to the Docker daemon.",
        "Install Docker or Podman, or start its service."
      ].join("\n")
    )
  })
})

describe("runTool", () => {
  it("returns the exit code and everything the program wrote", async () => {
    const script = "process.stdout.write('out'); process.stderr.write('err'); process.exitCode = 3"

    expect(await runTool(process.execPath, ["-e", script])).toEqual({
      code: 3,
      output: expect.stringMatching(/out|err/)
    })
  })

  it("stops a program that hangs", async () => {
    const result = await runTool(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { limitMs: 300 })

    expect(result).toEqual({ code: null, output: "" })
  })

  it("rejects when the program isn't installed", async () => {
    await expect(runTool("refracto-no-such-program", [])).rejects.toThrow("couldn't start")
  })
})
