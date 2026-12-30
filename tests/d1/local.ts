import { readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue, type StatementSync } from "node:sqlite";
import type { D1Database } from "@cloudflare/workers-types";

/**
 * Tiruan D1 untuk tes otomatis: SQLite bawaan Node dengan batas milik D1. Mesin D1
 * yang sebenarnya diuji lewat `npm run workers`, karena perantaranya lambat untuk ribuan kueri.
 */
class Statement {
  constructor(
    private readonly sqlite: DatabaseSync,
    private readonly sql: string,
    private readonly params: SQLInputValue[] = [],
  ) {
    if (sql.length > 100_000) throw new Error("D1_ERROR: statement too long: SQLITE_TOOBIG");
  }

  bind(...params: SQLInputValue[]) {
    if (params.length > 100) throw new Error("D1_ERROR: too many SQL variables: SQLITE_ERROR");
    for (const p of params) {
      if (p === undefined) throw new Error("D1_TYPE_ERROR: Type 'undefined' not supported");
      if (typeof p === "string" && p.length > 2_000_000) throw new Error("D1_ERROR: string or blob too big: SQLITE_TOOBIG");
    }
    return new Statement(this.sqlite, this.sql, params);
  }

  execute<T>(read: (statement: StatementSync, params: SQLInputValue[]) => T): T {
    try {
      const statement = this.sqlite.prepare(this.sql);
      // Penanda ?NNN diikat berdasarkan nomor.
      return read(statement, this.params);
    } catch (error) {
      throw new Error(`D1_ERROR: ${(error as Error).message}: SQLITE_ERROR`);
    }
  }

  rows() {
    const results = this.execute((s, p) => s.all(...p));
    return { success: true, results: results.map((row) => ({ ...row })), meta: {} };
  }

  async all() {
    return this.rows();
  }
  async run() {
    return this.rows();
  }
  async first() {
    return this.rows().results[0] ?? null;
  }
  async raw(options?: { columnNames?: boolean }) {
    return this.execute((s, p) => {
      const names = s.columns().map((column) => column.name);
      s.setReturnArrays(true);
      const rows = s.all(...p) as unknown as unknown[][];
      return options?.columnNames ? [names, ...rows] : rows;
    });
  }
}

export function openD1(): D1Database {
  const sqlite = new DatabaseSync(":memory:", { enableForeignKeyConstraints: true });
  const db = {
    prepare: (sql: string) => new Statement(sqlite, sql),
    async batch(statements: Statement[]) {
      sqlite.exec("BEGIN");
      try {
        const results = statements.map((statement) => statement.rows());
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        if (sqlite.isTransaction) sqlite.exec("ROLLBACK");
        throw error instanceof Error && !error.message.startsWith("D1_") ? new Error(`D1_ERROR: ${error.message}`) : error;
      }
    },
  };
  sqlite.exec(readFileSync("d1/0001_skema.sql", "utf8"));
  return db as unknown as D1Database;
}
