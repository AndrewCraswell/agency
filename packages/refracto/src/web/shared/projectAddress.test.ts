import { expect, it } from "vite-plus/test"
import { readProjectAddress } from "./projectAddress.ts"

it.each([
  ["/projects/k3v9x2m4p7q1w8e5r6t0/runs", "/projects/k3v9x2m4p7q1w8e5r6t0"],
  ["/projects/shop/runs/projects/other/", "/projects/shop"],
  ["/projects/shop", "/projects/shop"],
  ["/projects/shop/", "/projects/shop"],
  ["/projects/newsroom/runs", "/projects/newsroom"],
  ["/projects/new", ""],
  ["/projects/new/storybook", ""],
  ["/projects/setup/shop", ""],
  ["/projects/teams", ""],
  ["/projects/teams/storefront", ""],
  ["/projects", ""],
  ["/runs/projects/shop/runs", ""],
  ["/", ""]
])("finds the project of %s", (pathname, expected) => {
  expect(readProjectAddress(pathname)).toBe(expected)
})
