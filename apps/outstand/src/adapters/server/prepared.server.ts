import { is, SQL, type Query } from "drizzle-orm"
import { SQLiteAsyncDialect } from "drizzle-orm/sqlite-core"

const dialect = new SQLiteAsyncDialect()

// D1 batches can mix Drizzle statements with SQLite guards that depend on the previous write.
export function prepared(db: D1Database, query: SQL | { toSQL(): Query }) {
  const { sql, params } = is(query, SQL) ? dialect.sqlToQuery(query) : query.toSQL()

  return db.prepare(sql).bind(...params)
}
