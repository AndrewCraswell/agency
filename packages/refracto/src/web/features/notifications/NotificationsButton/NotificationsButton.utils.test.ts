import { expect, it } from "vite-plus/test"
import { createDemoSource } from "../../../../../demo/createDemoSource.ts"
import { groupByDay, inProject } from "./NotificationsButton.utils.ts"

const [notice] = (await createDemoSource().listNotices(null)).notices

const at = (id: string, createdAt: string) => ({ ...notice!, id, createdAt })

it("groups notifications by day, and names the whole month", () => {
  const notices = [
    at("1", "2026-12-22T12:00:00"),
    at("2", "2026-12-22T09:00:00"),
    at("3", "2026-12-21T12:00:00"),
    at("4", "2026-11-05T12:00:00")
  ]

  const days = groupByDay(notices, new Date("2026-12-22T13:00:00"))

  expect(days.map(({ name, notices: found }) => [name, ...found.map(({ id }) => id)])).toEqual([
    ["Today", "1", "2"],
    ["Yesterday", "3"],
    ["5 November", "4"]
  ])
})

it("finds the same page in another project", () => {
  expect(inProject("shop", "/runs/7?comments=open")).toBe("/projects/shop/runs/7?comments=open")
})
