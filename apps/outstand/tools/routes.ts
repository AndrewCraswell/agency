// These are private application handlers. Keep them separate from the organization resource contract.
const groups = {
  "Session and access": [
    ["GET", "auth-status", "Check sign-in availability"],
    ["GET / POST", "auth/*", "Delegated to Better Auth"],
    ["POST", "organization-tokens", "Create a scoped access token"],
    ["GET", "organizations", "Read members and invitations"],
    ["POST", "organizations", "Manage organizations, membership and invitations"]
  ],
  Desktop: [
    ["GET", "organization", "Open the active organization"],
    ["POST", "sample", "Switch sample preview"],
    ["PATCH", "organizations/{organizationId}", "Save related resource edits together"],
    ["PATCH", "organizations/{organizationId}/{collection}", "Edit one collection"],
    ["POST", "review-decisions", "Record a review decision"],
    ["POST", "reminder-runs", "Process due reminders"],
    ["POST", "media", "Upload an asset"],
    ["GET", "media/{id}", "Read an asset"],
    ["POST", "site", "Read brand details from a website"],
    ["POST", "local/delivery-runs", "Run the local worker"],
    ["GET", "local/mail", "Read the local test inbox"],
    ["GET", "local/observations", "Inspect account measurements"],
    ["GET", "local/deliveries", "Inspect delivery payloads and receipts"],
    ["POST", "local/deliveries/{id}/faults", "Simulate a delivery failure or timeout"],
    ["GET", "local/jobs", "Inspect background jobs"],
    ["POST", "local/events", "Simulate messages, measurements, billing or account health"],
    ["POST", "local/jobs/{id}/replays", "Retry a failed job"],
    ["POST", "local/authorizations", "Approve a simulated connection"]
  ],
  "Workspace access": [
    ["GET", "connections", "Read linked accounts"],
    ["POST", "connections", "Manage accounts and connection portals"],
    ["POST", "connect", "Use a client connection portal"],
    ["POST", "connection-email", "Send a connection invitation"],
    ["POST", "guest-links", "Manage guest access"],
    ["POST", "guest/verify", "Verify a review code"],
    ["GET", "guest/workspace", "Read the guest review queue"],
    ["GET", "guest/media/{id}", "Read an asset shared for review"],
    ["POST", "guest/review-decisions", "Submit a guest decision"],
    ["POST", "guest/exit", "End the guest session"]
  ],
  "Reports and metrics": [
    ["POST", "metric-imports", "Import performance data"],
    ["POST", "report-runs", "Process recurring reports"],
    ["POST", "report-links", "Manage report links"],
    ["POST", "shared-report", "Open a shared report"]
  ]
}

export function routeList() {
  return (
    `<main class="routes"><h1>Application routes</h1><p>These handlers sit outside the organization OpenAPI contract. Some can send emails or contact providers.</p>` +
    Object.entries(groups)
      .map(
        ([title, rows]) =>
          `<section><h2>${title}</h2>${rows
            .map(
              ([method, path, summary]) =>
                `<div><strong>${method}</strong><code>/api/${path}</code><span>${summary}</span></div>`
            )
            .join("")}</section>`
      )
      .join("") +
    "</main>"
  )
}
