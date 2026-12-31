import { spawn } from "node:child_process"
import { createRequire } from "node:module"
import { createServer } from "vite"
import { requireSandbox } from "./view.mjs"

function run(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { stdio: "inherit" })
    child.once("error", reject)
    child.once("exit", (code, signal) => {
      if (code === 0) {
        resolve()
      } else {
        reject(new Error(args[0] + " exited with " + (signal ?? code)))
      }
    })
  })
}

const server = await createServer({ clearScreen: false })

try {
  await server.listen()
  await requireSandbox()
  const cli = createRequire(import.meta.url).resolve("@playwright/test/cli")
  await run(["--test", "--test-concurrency=2", "tests/*.test.mjs"])
  await run([cli, "test", "--config", "tests/visual.config.mjs", "--reporter=list"])
} finally {
  await server.close()
}
