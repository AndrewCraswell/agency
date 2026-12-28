import { PassThrough } from "node:stream"
import { expect, it, onTestFinished, vi } from "vite-plus/test"
import { openKeyboard, type Keyboard } from "./keyboard.ts"

function openWith(text: string) {
  const setRawMode = vi.fn<(isRaw: boolean) => void>()
  const input = Object.assign(new PassThrough(), { setRawMode })
  const keyboard = openKeyboard(input)
  input.write(text)

  return { keyboard, setRawMode, input }
}

/** Writes down every key that counts, for as long as the test runs. */
function recordKeys({ read }: Keyboard): string[] {
  const keys: string[] = []

  const record = async () => {
    while (true) {
      keys.push(await read())
    }
  }

  void record()

  return keys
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

it("forgets what was typed before something new appears, except a wish to stop", async () => {
  const { keyboard } = openWith("ar1\u0003")
  keyboard.startOver()

  expect(await keyboard.read()).toBe("q")
})

it("counts letters only once something new was visible for a moment", async () => {
  vi.useFakeTimers()
  onTestFinished(() => void vi.useRealTimers())
  const { keyboard, input } = openWith("")
  const keys = recordKeys(keyboard)
  keyboard.startOver()
  input.write("a")
  await vi.advanceTimersByTimeAsync(200)
  input.write("r\u001B[C")
  await vi.advanceTimersByTimeAsync(200)
  input.write("1")
  await vi.advanceTimersByTimeAsync(200)

  expect(keys).toEqual(["right", "1"])
})

it("counts a letter once while someone holds it, and again after another press", async () => {
  vi.useFakeTimers()
  onTestFinished(() => void vi.useRealTimers())
  const { keyboard, input } = openWith("")
  const keys = recordKeys(keyboard)
  input.write("a")
  await vi.advanceTimersByTimeAsync(500)

  for (let repetition = 0; repetition < 50; repetition += 1) {
    input.write("a")
    await vi.advanceTimersByTimeAsync(33)
  }

  expect(keys).toEqual(["a"])

  for (let press = 0; press < 2; press += 1) {
    await vi.advanceTimersByTimeAsync(400)
    input.write("a")
  }

  await vi.advanceTimersByTimeAsync(400)

  expect(keys).toEqual(["a", "a", "a"])
})

it("lets someone hold an arrow", async () => {
  const { keyboard } = openWith("\u001B[B\u001B[B")

  expect([await keyboard.read(), await keyboard.read()]).toEqual(["down", "down"])
})
