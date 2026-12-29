import { expect, it } from "vite-plus/test"
import { refracto } from "./commands/refracto.ts"
import { findCommand } from "./findCommand.ts"

it.each([
  ["runs", "--branch"],
  ["settings", "--project"],
  ["projects", "--find"],
  ["projects", "--team"],
  ["teams", "--project"],
  ["people", "--find"],
  ["domains", "--project"],
  ["components", "--find"]
])("takes what follows %s %s as the value of the option, and not as a verb", async (noun, option) => {
  await expect(findCommand(refracto, [noun, option, "Shop"])).resolves.toMatchObject({
    name: `refracto ${noun}`,
    rest: [option, "Shop"]
  })
})

it("finds a verb after the options, also when a value looks like one", async () => {
  await expect(findCommand(refracto, ["teams", "--project", "list", "show", "Design"])).resolves.toMatchObject({
    name: "refracto teams show",
    rest: ["--project", "list", "Design"]
  })
})

it("takes the options that every command has before the noun", async () => {
  await expect(findCommand(refracto, ["--cwd", "web", "--json", "projects", "--find", "Shop"])).resolves.toMatchObject({
    name: "refracto projects",
    rest: ["--cwd", "web", "--json", "--find", "Shop"]
  })
})

it("still helps with a mistyped verb", async () => {
  await expect(findCommand(refracto, ["projects", "creat", "--name", "Shop"])).rejects.toMatchObject({
    code: "unknownCommand",
    next: "refracto projects create"
  })
})
