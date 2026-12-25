import { expect, it } from "vite-plus/test"
import { countWorkers } from "./countWorkers.ts"

it.each([
  ["half of the threads on someone's computer", 32, {}, 16],
  ["at least one", 1, {}, 1],
  ["every thread on a build machine", 4, { CI: "true" }, 4],
  ["every thread in Azure Pipelines", 4, { TF_BUILD: "True" }, 4]
])("uses %s", (_name, threads, environment, workers) => {
  expect(countWorkers(threads, environment)).toBe(workers)
})
