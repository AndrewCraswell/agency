import { PassThrough } from "node:stream"
import { expect, it, vi } from "vite-plus/test"
import { openKeyboard } from "./keyboard.ts"

function openWith(text: string) {
  const setRawMode = vi.fn<(isRaw: boolean) => void>()
  const input = Object.assign(new PassThrough(), { setRawMode })
  const keyboard = openKeyboard(input)
  input.write(text)

  return { keyboard, setRawMode }
}

it("reads letters, arrows, and signs one after the other", async () => {
  const { keyboard } = openWith("aR\u001B[D\u001B[C?1")
  const keys: string[] = []

  for (let index = 0; index < 6; index += 1) {
    keys.push(await keyboard.read())
  }

  expect(keys).toEqual(["a", "r", "left", "right", "?", "1"])
})

it("stops with Ctrl+C, which does nothing by itself while keys are read", async () => {
  expect(await openWith("\u0003").keyboard.read()).toBe("q")
})

it("gives the terminal back in the end", () => {
  const { keyboard, setRawMode } = openWith("")
  keyboard.close()

  expect(setRawMode.mock.calls).toEqual([[true], [false]])
})
