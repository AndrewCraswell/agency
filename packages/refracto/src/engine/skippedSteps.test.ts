import { expect, it } from "vite-plus/test"
import { findSkippedSteps } from "./skippedSteps.ts"

const names = (code: string, started: string[]) =>
  findSkippedSteps(code, started).map(({ depth, name }) => `${"  ".repeat(depth)}${name}`)

const built = `async({canvas:e,step:t,userEvent:n})=>{await t(\`Open\`,async()=>{await n.click(e.getByRole(\`button\`))}),
await t(\`Fill in\`,async()=>{await t("Name (first)",()=>r(1)),await t('Don\\'t send',()=>r(2))}),await t(\`Close\`,s)}`

it("lists the steps after the last one that started, with the ones inside them", () => {
  expect(names(built, ["Open"])).toEqual(["Fill in", "  Name (first)", "  Don't send", "Close"])
  expect(names(built, ["Open", "Fill in", "Name (first)"])).toEqual(["  Don't send", "Close"])
  expect(names(built, ["Open", "Fill in", "Name (first)", "Don't send", "Close"])).toEqual([])
})

it("lists every step when none had started", () => {
  expect(names(built, [])).toHaveLength(5)
})

it("follows a step that runs again", () => {
  const loop = `async ({ step }) => { for (const name of names) { await step("Open", open); await step("Close", close) } }`

  expect(names(loop, ["Open", "Close", "Open"])).toEqual(["Close"])
  expect(
    names(`async ({ step }) => { step("Open", a); step("Check", b); step("Open", c); step("Close", d) }`, [
      "Open",
      "Check",
      "Open"
    ])
  ).toEqual(["Close"])
})

it.each([
  ["a context without destructuring", `async (context) => { await context.step("Close", close) }`],
  ["a context without brackets", `async e=>{await e.step("Close",t)}`],
  ["a method", `async play({ canvas, step }) { await step("Close", close) }`],
  ["a bracket in a pattern", `({step:t})=>{e.getByText(/don't \\(yet/),t("Close",n)}`],
  ["a bracket in a comment", `({ step }) => { /* ( */ step("Close", close) // step("Old", old)\n }`]
])("reads %s", (_name, code) => {
  expect(names(code, [])).toEqual(["Close"])
})

it("finds none when a label is made while the test runs, or nothing is called step", () => {
  expect(names("async({step:t})=>{await t(`Item ${e}`,n)}", [])).toEqual([])
  expect(names(`async({canvas:t})=>{await t("Close",n)}`, [])).toEqual([])
  expect(names("", [])).toEqual([])
})
