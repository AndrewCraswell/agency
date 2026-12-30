import { clearParentGitEnvironment, initTestRepository } from "@better-apps/refracto/fixtures/gitRepository"
import { createTemporaryFolder } from "@better-apps/refracto/fixtures/temporaryFolder"
import { runOrFail } from "@better-apps/refracto/project/processes"
import { expect, it } from "vite-plus/test"
import { parseRemote, readRemotes } from "./readRemotes.ts"

const SHOP = { host: "github.com", path: "contoso/shop" }

it("reads every form of an address", () => {
  const addresses = [
    "https://github.com/contoso/shop.git",
    "https://github.com/contoso/shop/",
    "https://alex:secret@GitHub.com/contoso/shop",
    "git@github.com:contoso/shop.git",
    "github.com:contoso/shop",
    "ssh://git@github.com/contoso/shop.git",
    "ssh://git@ssh.github.com:443/contoso/shop.git"
  ]

  for (const address of addresses) {
    expect(parseRemote(address)).toEqual(SHOP)
  }
})

it("knows no service for a name that only this computer has, and no repository for a folder", () => {
  expect(parseRemote("git@github-work:contoso/shop.git")).toEqual({ host: null, path: "contoso/shop" })

  for (const folder of ["../shop", "/srv/git/shop.git", "C:\\git\\shop", "C:/git/shop", "file:///srv/git/shop.git"]) {
    expect(parseRemote(folder)).toBeNull()
  }
})

it("starts with the repository that this one was cloned from", async () => {
  clearParentGitEnvironment()
  const folder = await createTemporaryFolder()
  expect(await readRemotes(folder)).toEqual([])

  initTestRepository(folder)
  expect(await readRemotes(folder)).toEqual([])

  await runOrFail("git", ["remote", "add", "company", "https://github.com/contoso/shop.git"], folder)
  await runOrFail("git", ["remote", "add", "origin", "git@github.com:alex/shop.git"], folder)

  expect(await readRemotes(folder)).toEqual([{ host: "github.com", path: "alex/shop" }, SHOP])
})
