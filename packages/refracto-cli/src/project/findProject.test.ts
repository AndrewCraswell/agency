import { expect, it } from "vite-plus/test"
import { chooseProject } from "./findProject.ts"

const web = { folder: "packages/web" }
const admin = { folder: "packages/web/admin" }
const docs = { folder: "docs" }
const everything = { folder: null }

it("chooses the closest project around the folder", () => {
  const projects = [everything, docs, web, admin]

  expect(chooseProject(projects, "packages/web/src/")).toBe(web)
  expect(chooseProject(projects, "packages/web/admin/")).toBe(admin)
  expect(chooseProject(projects, "packages/website/")).toBe(everything)
  expect(chooseProject(projects, "")).toBe(everything)
})

it("chooses a project below the folder only when it is the only one", () => {
  expect(chooseProject([web], "")).toBe(web)
  expect(chooseProject([docs, web], "packages/")).toBe(web)
  expect(chooseProject([docs, web], "")).toBeNull()
  expect(chooseProject([docs, web], "scripts/")).toBeNull()
  expect(chooseProject([web], "docs/")).toBeNull()
})

it("chooses none of two projects with the same folder", () => {
  expect(chooseProject([everything, web, { ...web }], "packages/web/")).toBeNull()
  expect(chooseProject([everything, web, { ...web }], "docs/")).toBe(everything)
  expect(chooseProject([everything, { ...everything }], "")).toBeNull()
})
