import { DrizzleVisualizer, getSnapshot } from "@drizzle-lab/visualizer"
import "@drizzle-lab/visualizer/style.css"
import { useState } from "react"
import { createRoot } from "react-dom/client"
import * as schema from "../src/db/schema.ts"

const snapshot = getSnapshot(schema, "sqlite")

if (snapshot.dialect !== "sqlite") {
  throw new Error("Expected a SQLite schema.")
}

const tables = Object.values(snapshot.tables)
const names = [...Object.keys(snapshot.tables), ...Object.keys(snapshot.views)].sort()
const references = tables.flatMap((table) => Object.values(table.foreignKeys))

const areas = new Map([
  [
    "organization",
    {
      name: "Organization access",
      tables: [
        "user",
        "organizations",
        "workspaces",
        "channel_links",
        "provider_accounts",
        "workspace_grants",
        "invitation_grants",
        "organization_members",
        "organization_invites",
        "organization_sessions",
        "session"
      ]
    }
  ],
  [
    "identity",
    { name: "Sign-in and tokens", tables: ["user", "session", "account", "verification", "organization_tokens"] }
  ],
  [
    "connections",
    {
      name: "Workspace connections",
      tables: [
        "workspaces",
        "simulated_channels",
        "channel_links",
        "connection_portals",
        "connection_requests",
        "connection_emails",
        "provider_accounts",
        "provider_jobs"
      ]
    }
  ],
  [
    "publishing",
    {
      name: "Publishing",
      tables: [
        "publications",
        "reservation_batches",
        "outbox",
        "posts",
        "reservations",
        "deliveries",
        "delivery_attempts",
        "simulated_receipts",
        "api_receipts"
      ]
    }
  ],
  [
    "reports",
    {
      name: "Reviews and reports",
      tables: [
        "workspaces",
        "review_decisions",
        "decision_targets",
        "guest_reviews",
        "reports",
        "report_links",
        "report_snapshots",
        "metrics"
      ]
    }
  ],
  ["media-library", { name: "Media library", tables: ["media", "uploads", "upload_chunks", "media_access"] }]
])

const params = new URLSearchParams(location.search)
const initial = params.get("table") ?? params.get("area") ?? "organization"

// Spread the large organization fan-out across lanes so the full schema fits a laptop screen.
const overview = [
  ["user", "account", "verification", "organization_projection", "commit_checks"],
  ["session", "organization_members", "organization_invites", "organization_sessions", "organization_tokens"],
  [
    "organizations",
    "organization_properties",
    "organization_events",
    "resource_versions",
    "activity",
    "alerts",
    "conversations"
  ],
  ["workspaces", "channel_links", "reports", "posts", "uploads", "accounts", "media", "metrics"],
  ["connection_portals", "provider_accounts", "provider_jobs", "report_links", "reservations", "upload_chunks"],
  [
    "connection_emails",
    "connection_requests",
    "simulated_channels",
    "guest_reviews",
    "report_snapshots",
    "media_access"
  ],
  [
    "workspace_grants",
    "invitation_grants",
    "review_decisions",
    "decision_targets",
    "reservation_batches",
    "publications"
  ],
  ["outbox", "simulated_events", "simulated_mail"],
  ["api_receipts", "deliveries", "delivery_attempts", "simulated_receipts"]
].flatMap((lane, index) => {
  let y = 0

  return lane.flatMap((id) => {
    const table = tables.find((t) => t.name === id)
    const view = Object.values(snapshot.views).find((v) => v.name === id)
    const columns = table?.columns ?? view?.columns

    if (!columns) {
      return []
    }

    const position = { x: index * 470, y }
    const checks = Object.keys(table?.checkConstraints ?? {}).length
    y += 150 + (Object.keys(columns).length + checks) * 52

    return [{ id, position }]
  })
})

function neighborhood(name: string) {
  if (!name) {
    return snapshot
  }

  const area = areas.get(name)
  const related = new Set(area?.tables ?? [name])

  if (!area) {
    for (const key of references) {
      if (key.tableFrom === name) {
        related.add(key.tableTo)
      }

      if (key.tableTo === name) {
        related.add(key.tableFrom)
      }
    }
  }

  const visible = tables
    .filter((t) => related.has(t.name))
    .map((t) => [
      t.name,
      {
        ...t,
        foreignKeys: Object.fromEntries(Object.entries(t.foreignKeys).filter(([, key]) => related.has(key.tableTo)))
      }
    ])

  return {
    ...snapshot,
    // Drizzle Lab persists node positions per project. A layout belongs to just one selection.
    projectId: "outstand-" + name,
    tables: Object.fromEntries(visible),
    views: Object.fromEntries(Object.entries(snapshot.views).filter(([view]) => view === name))
  }
}

function description(focus: string, count: number) {
  if (!focus) {
    return `${tables.length} tables, ${references.length} foreign keys and ${Object.keys(snapshot.views).length} view`
  }

  if (areas.has(focus)) {
    return `${count} tables. Lines show declared foreign keys.`
  }

  if (count === 0) {
    return "View definition"
  }

  if (count === 1) {
    return "No declared foreign keys"
  }

  return count === 2 ? "1 related table" : `${count - 1} related tables`
}

function Details({ focus }: { focus: string }) {
  const table = tables.find((t) => t.name === focus)

  if (!table) {
    return null
  }

  const keys = references.filter((k) => k.tableFrom === focus || k.tableTo === focus)
  const indexes = Object.values(table.indexes)
  const constraints = Object.values(table.checkConstraints)

  return (
    <details id="structure">
      <summary>Inspect {focus}</summary>
      <div>
        <h2>Foreign keys</h2>
        {keys.length === 0 && <p>No declared foreign keys.</p>}
        {keys.map((k) => (
          <p key={k.name}>
            <a href={`?table=${k.tableFrom}`}>{k.tableFrom}</a> ({k.columnsFrom.join(", ")}) references{" "}
            <a href={`?table=${k.tableTo}`}>{k.tableTo}</a> ({k.columnsTo.join(", ")}) on delete {k.onDelete}
          </p>
        ))}
        <h2>Indexes and checks</h2>
        {indexes.map((i) => (
          <p key={i.name}>
            <strong>{i.name}</strong> {i.isUnique && "Unique "}
            <code>
              ({i.columns.join(", ")}) {i.where && "WHERE " + i.where}
            </code>
          </p>
        ))}
        {constraints.map((c) => (
          <p key={c.name}>
            <strong>{c.name}</strong> <code>{c.value}</code>
          </p>
        ))}
        {indexes.length === 0 && constraints.length === 0 && <p>No additional indexes or checks.</p>}
      </div>
    </details>
  )
}

function Diagram() {
  const [focus, setFocus] = useState(names.includes(initial) || areas.has(initial) ? initial : "")
  const visible = neighborhood(focus)

  function select(name: string) {
    const url = new URL(location.href)

    url.searchParams.delete("area")
    url.searchParams.delete("table")
    url.searchParams.set(areas.has(name) ? "area" : "table", name)

    history.replaceState(null, "", url)
    setFocus(name)
  }

  const count = Object.keys(visible.tables).length

  return (
    <>
      <div id="focus">
        <label htmlFor="table">Focus on</label>
        <select id="table" value={focus} onChange={(e) => select(e.target.value)}>
          <option value="">Full schema</option>
          <optgroup label="Areas">
            {Array.from(areas, ([id, area]) => (
              <option key={id} value={id}>
                {area.name}
              </option>
            ))}
          </optgroup>
          <optgroup label="Tables and views">
            {names.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </optgroup>
        </select>
        {focus && <a href="/dev/erd?table=">Show all</a>}
        <p aria-live="polite">{description(focus, count)}</p>
      </div>
      <Details key={focus} focus={focus} />
      <section id="graph" aria-label="Drizzle Lab schema diagram">
        <DrizzleVisualizer
          key={focus}
          snapshot={visible}
          initialNodesPositions={focus ? undefined : overview}
          theme="light"
          showMiniMap={!focus}
        />
      </section>
    </>
  )
}

const root = document.getElementById("diagram")

if (root) {
  createRoot(root).render(<Diagram />)
}
