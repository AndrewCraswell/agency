import { expect, it } from "vite-plus/test"
import { pathTo } from "../../../shared/folders.ts"
import { describeTeamsOnly, firstTeams, storybookIn } from "./NewProjectPage.utils.ts"

it.each([
  ["Only its teams", []],
  ["Only Booking", ["Booking"]],
  ["Only Booking and Payments", ["Booking", "Payments"]],
  ["Only its 3 teams", ["Booking", "Loyalty", "Payments"]]
])("says “%s”", (text, names) => {
  expect(describeTeamsOnly(names)).toBe(text)
})

it.each([
  ["none", [], []],
  ["one", ["booking"], ["booking"]],
  ["several", ["booking", "payments"], []]
])("starts with someone's own team when they are in %s", (_, own, chosen) => {
  const teams = ["booking", "loyalty", "payments"].map((id) => ({ id, name: id, isMine: own.includes(id) }))

  expect(firstTeams(teams)).toEqual(chosen)
})

it.each([
  ["", [""]],
  ["packages", ["", "packages"]],
  ["packages/ui/web", ["", "packages", "packages/ui", "packages/ui/web"]]
])("lists the folders on the way to “%s”", (folder, folders) => {
  expect(pathTo(folder)).toEqual(folders)
})

it.each([
  ["packages/ui", "ui"],
  ["", "shop"]
])("names a Storybook in “%s” after its folder, or after the repository", (folder, name) => {
  expect(storybookIn(folder, "contoso/shop").name).toBe(name)
})
