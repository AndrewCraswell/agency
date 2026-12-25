import assert from "node:assert/strict"
import { readdir } from "node:fs/promises"
import { registerHooks } from "node:module"
import { test } from "node:test"

await test("domain rules and application operations load in plain Node without the UI, Worker or provider adapters", async () => {
  const domain = new URL("../src/domain/", import.meta.url)
  const application = new URL("../src/application/", import.meta.url)

  const hooks = registerHooks({
    resolve(specifier, context, resolve) {
      const result = resolve(specifier, context)

      if (context.parentURL?.startsWith(domain.href) || context.parentURL?.startsWith(application.href)) {
        const internal =
          result.url.startsWith(domain.href) ||
          (context.parentURL.startsWith(application.href) && result.url.startsWith(application.href))

        assert.ok(internal || specifier === "zod", context.parentURL + " must not load " + specifier)
      }

      return result
    }
  })

  try {
    for (const dir of [domain, application]) {
      const files = await readdir(dir, { recursive: true })

      for (const file of files) {
        if (file.endsWith(".ts")) {
          await import(new URL(file.replaceAll("\\", "/"), dir))
        }
      }
    }
  } finally {
    hooks.deregister()
  }
})
