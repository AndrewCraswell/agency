import type { Failure } from "../../application/ports"

export function reply<T>(body: T, status = 200) {
  return Response.json(body, { headers: { "Cache-Control": "private, no-store" }, status })
}

export function problem(message: string, status = 400) {
  return reply({ error: message }, status)
}

export function forbidden() {
  return problem("You don’t have access to do that.", 403)
}

export function conflict() {
  return problem("Your workspace changed. Reload before trying again.", 409)
}

export function failed(result: Failure) {
  switch (result.failure) {
    case "forbidden":
      return forbidden()
    case "conflict":
      return conflict()
    case "invalid":
      return problem(result.message || "Check your changes")
    case "tooLarge":
      return problem(result.message || "Workspace too large", 413)
  }
}

export function apiProblem(status: number, code: string, title: string, base?: Headers) {
  const headers = new Headers(base)
  headers.set("Content-Type", "application/problem+json")
  headers.set("Cache-Control", "private, no-store")

  if (status === 401) {
    headers.set("WWW-Authenticate", "Bearer")
  }

  if (status === 503) {
    headers.set("Retry-After", "30")
  }

  return Response.json({ type: "/problems/" + code, status, code, title }, { status, headers })
}
