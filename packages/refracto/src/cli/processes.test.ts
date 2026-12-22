import { expect, it } from "vitest"
import { createRunBinary, runCommand } from "./processes.ts"

const printArguments = ["-p", "JSON.stringify(process.argv.slice(1))"]

it("passes arguments through unchanged, including spaces and shell symbols", async () => {
  const args = ["C:\\My Project\\out", "a & b", "(c)", "^d | e", "--flag=value"]
  const { code, output } = await runCommand("node", [...printArguments, "--", ...args], process.cwd())

  expect(code).toBe(0)
  expect(JSON.parse(output)).toEqual(args)
})

it("shows a failed command and what it printed", async () => {
  const run = createRunBinary(
    { name: "node", commandFor: (binary, args) => ({ command: "node", args: ["-e", binary, ...args] }) },
    process.cwd()
  )

  await expect(run("console.log('Missing story');process.exit(3)", [])).rejects.toThrow("Missing story")
})
