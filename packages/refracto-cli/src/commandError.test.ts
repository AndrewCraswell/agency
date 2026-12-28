import { CommandError, describeError } from "@better-apps/refracto/commandError"
import { expect, it } from "vite-plus/test"

it("ends with a code of its own while a run isn't finished, so that a script knows to try again", () => {
  const next = "refracto status --run 12"

  expect(describeError(new CommandError("Not yet.", { code: "runNotFinished", next }))).toEqual({
    error: { code: "runNotFinished", message: "Not yet.", next },
    nextReason: null,
    exitCode: 4
  })
  expect(describeError(new Error("Broken."))).toEqual({
    error: { code: "failed", message: "Broken.", next: null },
    nextReason: null,
    exitCode: 2
  })
})

it("tells a script apart that has to sign in first", () => {
  const error = new CommandError("Nobody is signed in.", {
    code: "signInNeeded",
    next: "refracto login",
    nextReason: "Sign in"
  })

  expect(describeError(error)).toMatchObject({ nextReason: "Sign in", exitCode: 3 })
})
