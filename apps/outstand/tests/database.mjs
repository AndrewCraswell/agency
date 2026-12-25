import { readFileSync } from "node:fs"
import { DatabaseSync } from "node:sqlite"

export function database() {
  const sql = new DatabaseSync(":memory:")
  sql.exec(readFileSync(new URL("../src/adapters/server/schema.sql", import.meta.url), "utf8"))

  function prepare(query, args = []) {
    const stmt = sql.prepare(query)

    return {
      bind: (...values) => prepare(query, values),
      run: () => ({ meta: stmt.run(...args) }),
      all: () => ({ results: stmt.all(...args) }),
      raw() {
        stmt.setReturnArrays(true)

        return stmt.all(...args)
      },
      first(field) {
        const row = stmt.get(...args)

        return field ? row?.[field] : (row ?? null)
      }
    }
  }

  return {
    sql,
    db: {
      prepare,
      batch(statements) {
        sql.exec("BEGIN")

        try {
          const results = statements.map((s) => {
            const rows = s.all()

            return { ...rows, meta: sql.prepare("SELECT changes() AS changes").get() }
          })

          sql.exec("COMMIT")

          return results
        } catch (error) {
          sql.exec("ROLLBACK")
          throw error
        }
      }
    }
  }
}
