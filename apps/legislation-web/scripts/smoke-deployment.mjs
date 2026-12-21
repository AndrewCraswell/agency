import { apiSmokeConfig, requestApiMachineAccessToken } from "./api-smoke-config.mjs"

// This script runs before workspace dependencies are installed.
function isTextValue(value) {
  return Object(value) !== value && value?.constructor === String
}

const configuration = apiSmokeConfig(process.env)
const { base, expectedCommitSha } = configuration

const boundedFetch = (path, headers = {}) =>
  fetch(new URL(path, base), {
    headers,
    redirect: "error",
    signal: AbortSignal.timeout(30_000)
  })

const health = await boundedFetch("/health")
const ready = await boundedFetch("/ready")

if (!health.ok || !ready.ok) {
  throw new Error(`Web health smoke failed: health=${health.status}, ready=${ready.status}`)
}

const healthBody = await health.json()
const readyBody = await ready.json()

if (healthBody.commitSha !== expectedCommitSha || readyBody.commitSha !== expectedCommitSha) {
  throw new Error("Web deployment commit does not match the expected Git commit")
}

const token = await requestApiMachineAccessToken(configuration)
const api = await boundedFetch("/api/jurisdictions?limit=1", { authorization: `Bearer ${token}` })

if (!api.ok) {
  throw new Error(`Authenticated API smoke failed with status ${api.status}`)
}

const body = await api.json()
const correlationId = api.headers.get("x-correlation-id")

if (
  !Array.isArray(body?.data) ||
  correlationId === null ||
  body.meta?.correlationId !== correlationId ||
  body.meta?.limit !== 1 ||
  !(body.meta?.truncated === true || body.meta?.truncated === false) ||
  !isTextValue(body.links?.self) ||
  !(body.links?.next === null || isTextValue(body.links?.next))
) {
  throw new Error("Authenticated API smoke returned invalid page metadata")
}

const item = body.data[0]

if (item !== undefined) {
  const canonical = isTextValue(item.canonicalUrl) ? URL.parse(item.canonicalUrl) : null

  if (
    !isTextValue(item.id) ||
    item.id.length === 0 ||
    !canonical ||
    !["http:", "https:"].includes(canonical.protocol) ||
    !Array.isArray(item.sources) ||
    item.sources.length === 0 ||
    !isTextValue(item.updatedAt) ||
    Number.isNaN(Date.parse(item.updatedAt))
  ) {
    throw new Error("Authenticated API smoke returned a non-canonical item")
  }
}

process.stdout.write(
  `${JSON.stringify({ api: api.status, commitSha: expectedCommitSha, health: health.status, ready: ready.status })}\n`
)
