import { execFileSync } from "node:child_process"
import { writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { is, SQL } from "drizzle-orm"
import { getTableConfig, SQLiteSyncDialect, SQLiteTable } from "drizzle-orm/sqlite-core"
import * as schema from "../src/db/schema.ts"

const dialect = new SQLiteSyncDialect()
const kit = fileURLToPath(new URL("bin.cjs", import.meta.resolve("drizzle-kit")))

export function bootstrapSql() {
  const ddl = execFileSync(process.execPath, [kit, "export", "--dialect", "sqlite", "--schema", "./src/db/schema.ts"], {
    cwd: new URL("../", import.meta.url),
    encoding: "utf8"
  }).replaceAll("\r\n", "\n")

  // Keep unnamed UNIQUE constraints inline so an existing database won't get duplicate indexes.
  const constraints = new Map()

  let output = ddl.replace(/^CREATE UNIQUE INDEX `\w+_unique` ON `(\w+)` (\([`\w,]+\));$/gm, (_, name, columns) => {
    const list = constraints.get(name) ?? []
    list.push("UNIQUE" + columns)
    constraints.set(name, list)

    return ""
  })

  // Kit splits expressions at commas. Render expression indexes directly from the Drizzle metadata.
  for (const table of Object.values(schema)) {
    if (!is(table, SQLiteTable)) {
      continue
    }

    for (const { config } of getTableConfig(table).indexes) {
      if (!config.columns.some((c) => is(c, SQL))) {
        continue
      }

      const columns = config.columns
        .map((c) => (is(c, SQL) ? dialect.sqlToQuery(c).sql : dialect.escapeName(c.name)))
        .join(",")

      const pattern = new RegExp(
        "(INDEX " + dialect.escapeName(config.name).replaceAll('"', "`") + " ON [^\\n(]+)\\(.*?\\)(?= WHERE |;)",
        "i"
      )

      if (!pattern.test(output)) {
        throw new Error("Missing index " + config.name)
      }

      output = output.replace(pattern, (_, head) => head + "(" + columns + ")")
    }
  }

  return (
    output
      .replace(/CREATE TABLE `(\w+)` \(([\s\S]*?)\n\);/g, (statement, name, columns) => {
        const rules = constraints.get(name)

        return rules ? statement.replace(columns, () => columns + ",\n\t" + rules.join(",\n\t")) : statement
      })
      .replace(/CREATE ((?:UNIQUE )?INDEX|TABLE|VIEW) /g, "CREATE $1 IF NOT EXISTS ")
      .replaceAll(" PRIMARY KEY NOT NULL", " PRIMARY KEY")
      .replaceAll("integer DEFAULT false", "integer DEFAULT 0")
      .replace(/[ \t]+$/gm, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim() + "\n"
  )
}

if (import.meta.main) {
  writeFileSync(new URL("../src/adapters/server/schema.sql", import.meta.url), bootstrapSql())
}
