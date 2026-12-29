import { NovuCore } from "@novu/api/core.js"
import { workflowsCreate } from "@novu/api/funcs/workflowsCreate.js"
import { workflowsGet } from "@novu/api/funcs/workflowsGet.js"
import { NovuError } from "@novu/api/models/errors/novuerror.js"
import { novuWorkflows } from "./novuWorkflows.ts"

const { NOVU_SECRET_KEY: secretKey, NOVU_SERVER: serverURL } = process.env

if (!secretKey) {
  throw new Error("Set NOVU_SECRET_KEY to the secret key of Novu’s Development environment.")
}

const novu = new NovuCore({ secretKey, serverURL })

/** Adds what is missing in Novu, and leaves the rest as it is. */
for (const workflow of novuWorkflows) {
  const found = await workflowsGet(novu, workflow.workflowId)

  if (!found.ok && !(found.error instanceof NovuError && found.error.statusCode === 404)) {
    throw found.error
  }

  if (!found.ok) {
    const created = await workflowsCreate(novu, workflow)

    if (!created.ok) {
      throw created.error
    }
  }

  process.stdout.write(`${workflow.workflowId}: ${found.ok ? "already there" : "added"}\n`)
}
