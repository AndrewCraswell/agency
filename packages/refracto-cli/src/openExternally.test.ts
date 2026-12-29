import { ChildProcess } from "node:child_process"
import { expect, it, onTestFinished, vi } from "vite-plus/test"
import { openAddress, openFile, type StartProgram } from "./openExternally.ts"

const STORY = "https://storybooks.example/run/?path=/story/button--primary&args=a:1"

function useSystem(platform: NodeJS.Platform) {
  const system = vi.spyOn(process, "platform", "get").mockReturnValue(platform)
  onTestFinished(() => system.mockRestore())

  return vi.fn<StartProgram>(() => new ChildProcess())
}

it("keeps an address with a query in one piece on Windows", () => {
  const start = useSystem("win32")
  openAddress(STORY, vi.fn<() => void>(), start)

  expect(start).toHaveBeenCalledWith(
    "explorer.exe",
    [`"${STORY}"`],
    expect.objectContaining({ windowsVerbatimArguments: true })
  )

  openAddress(`https://refracto.example/a" /select,"C:\\b?c="d#"e`, vi.fn<() => void>(), start)
  expect(start.mock.lastCall?.[1][0]?.slice(1, -1)).not.toContain('"')
})

it.each([
  ["darwin", "open"],
  ["linux", "xdg-open"]
] as const)("gives %s the address as it is", (platform, command) => {
  const start = useSystem(platform)
  openAddress(STORY, vi.fn<() => void>(), start)

  expect(start).toHaveBeenCalledWith(command, [STORY], expect.objectContaining({ windowsVerbatimArguments: false }))
})

it.each(["file:///C:/Windows/System32/calc.exe", "C:\\Windows\\System32\\calc.exe", "ms-settings:", "/etc/passwd", ""])(
  "never opens %j as a page",
  (address) => {
    const start = useSystem("win32")

    expect(() => openAddress(address, vi.fn<() => void>(), start)).toThrow("isn't the address of a web page")
    expect(start).not.toHaveBeenCalled()
  }
)

it("opens a file, also with spaces in its name", () => {
  const start = useSystem("win32")
  openFile("C:\\shop web\\after.png", vi.fn<() => void>(), start)

  expect(start).toHaveBeenCalledWith("explorer.exe", ['"C:\\shop web\\after.png"'], expect.anything())
})
