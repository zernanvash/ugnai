import pg from "pg";
import { DatabaseSync } from "node:sqlite";

export function connect(url, filename = "ugnai.sqlite") {
  if (url) {
    const pool = new pg.Pool({ connectionString: url });
    return {
      query: async (sql, params = []) => (await pool.query(sql, params)).rows,
      async script(sql) {
        const client = await pool.connect();
        try {
          await client.query(sql);
        } catch (error) {
          await client.query("ROLLBACK");
          throw error;
        } finally {
          client.release();
        }
      },
      close: () => pool.end(),
    };
  }
  const db = new DatabaseSync(filename);
  db.exec("PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  return {
    async query(sql, params = []) {
      const args = [];
      const statement = sql.replace(/\$(\d+)/g, (_, n) => {
        args.push(params[Number(n) - 1]);
        return "?";
      });
      return db.prepare(statement).all(...args);
    },
    script: (sql) => db.exec(sql),
    close: () => db.close(),
  };
}

let connection;
export function database() {
  return (connection ??= connect(process.env.DATABASE_URL));
}
