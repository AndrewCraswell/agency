import { expect, it } from "vite-plus/test"
import { parseCommit, runCommand, runOrFail } from "./processes.ts"

const printArguments = ["-p", "JSON.stringify(process.argv.slice(1))"]

it("passes arguments through unchanged, including spaces and shell symbols", async () => {
  const args = ["C:\\My Project\\out", "a & b", "(c)", "^d | e", "--flag=value"]
  const { code, output } = await runCommand("node", [...printArguments, "--", ...args], process.cwd())

  expect(code).toBe(0)
  expect(JSON.parse(output)).toEqual(args)
})

it("shows a failed command and what it printed", async () => {
  const failing = runOrFail("node", ["-e", "console.log('Missing story');process.exit(3)"], process.cwd())

  await expect(failing).rejects.toThrow("Missing story")
})

it("reads a commit's ID, who wrote it and its first line", () => {
  const headers = [
    "9c1d4e7",
    "tree 1f2e",
    "author Ada Kowalski <ada@example.com> 1767225600 +0100",
    "committer Lydia Bauer <lydia@example.com> 1767225600 +0100"
  ].join("\n")

  const message = "    Refresh dialog and buttons\n    \n    The corners match the new spec.\n\0"
  const author = { name: "Ada Kowalski", email: "ada@example.com" }

  expect(parseCommit(`${headers}\n\n${message}`)).toEqual({
    commit: "9c1d4e7",
    title: "Refresh dialog and buttons",
    author
  })
  expect(parseCommit(`${headers}\n\n\0`)).toEqual({ commit: "9c1d4e7", title: null, author })
  expect(parseCommit("")).toEqual({ commit: "unknown", title: null, author: null })
})
