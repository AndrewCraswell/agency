import assert from "node:assert/strict"
import { scopeKey } from "../src/adapters/scope.ts"
import { newWorkspace } from "../src/domain/posts.ts"
import { requireSandbox, sandbox as origin } from "./view.mjs"

await requireSandbox()

const base = "/api/"

export async function agency() {
  const credentials = {
    email: crypto.randomUUID() + "@example.test",
    name: "Local agency",
    password: crypto.randomUUID()
  }

  const registered = await fetch(origin + base + "auth/sign-up/email", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify(credentials)
  })

  assert.equal(registered.status, 200)

  const cookie = registered.headers
    .getSetCookie()
    .find((s) => s.includes("session_token="))
    .split(";")[0]

  const initial = await (await fetch(origin + base + "organization", { headers: { cookie } })).json()
  const root = "organizations/" + initial.session.organizationId

  const call = async (path, method = "GET", body, headers = {}, status = 200) => {
    const options = {
      method,
      headers: {
        cookie,
        origin,
        "X-Outstand-Scope": scopeKey(initial.session),
        "X-Outstand-Local": "simulate",
        "Content-Type": "application/json",
        ...headers
      }
    }

    if (body !== undefined) {
      options.body = body instanceof Uint8Array ? body : JSON.stringify(body)
    }

    const res = await fetch(origin + base + path, { ...options, redirect: "error" })

    const raw = await res.text()
    assert.equal(
      res.status,
      status,
      method + " " + path + " returned " + res.status + " " + (res.status >= 400 ? raw.slice(0, 170) : "")
    )

    return { tag: res.headers.get("ETag"), data: raw ? JSON.parse(raw) : null }
  }

  const workspace = newWorkspace("Local test")
  await call(root + "/workspaces", "PATCH", { append: [workspace] }, { "If-Match": '"0"' })

  return { root, call, workspaceId: workspace.id, cookie }
}
