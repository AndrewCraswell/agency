import { execFileSync } from "node:child_process"
import { createRequire } from "node:module"

/**
 * Adds the organization and the project that this dashboard had before it had several, and shows them. When they are
 * there, it changes nothing. The README says how to run it. Without a database, it only shows what it would do.
 */

/**
 * The files are in the bucket under these two IDs, so they can't be random like those of later organizations and
 * projects.
 */
const ORGANIZATION = "betterapps"
const PROJECT = "refracto"

/** GitHub's own ID for the repository, which stays the same when its name changes. */
const REPOSITORY = { host: "github.com", id: "1296008341", path: "AndrewCraswell/agency" }

const NOW = "unixepoch() * 1000"

const [workosId, databaseId] = process.argv.slice(2)

if (!workosId?.startsWith("org_")) {
  throw new Error("Give it the organization's ID at WorkOS, which starts with `org_`, and then the ID of the database.")
}

const statements = [
  {
    sql: `INSERT INTO organizations (id, workos_id, name, created_at) VALUES (?, ?, ?, ${NOW}) ON CONFLICT (id) DO NOTHING`,
    params: [ORGANIZATION, workosId, "Better Apps"]
  },
  {
    sql: `INSERT INTO projects (id, organization_id, name, host, repository_id, repository, folder, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ${NOW}) ON CONFLICT (id) DO NOTHING`,
    params: [
      PROJECT,
      ORGANIZATION,
      "@better-apps/refracto",
      REPOSITORY.host,
      REPOSITORY.id,
      REPOSITORY.path,
      "packages/refracto"
    ]
  },
  {
    sql: `SELECT p.id AS project, o.id AS organization, o.workos_id AS workosId, p.repository_id AS repositoryId, p.folder
      FROM projects p JOIN organizations o ON o.id = p.organization_id WHERE p.id = ?`,
    params: [PROJECT]
  }
]

const batch = JSON.stringify(statements)

if (databaseId) {
  const cf = createRequire(import.meta.url)
    .resolve("cf/package.json")
    .replace("package.json", "bin/cf")

  execFileSync(process.execPath, [cf, "d1", "query", databaseId, "--batch", batch], { stdio: "inherit" })
} else {
  process.stdout.write(`${batch}\n`)
}
