import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { getDatabaseEnv } from "@/lib/env";
import * as schema from "./schema";

type DrizzleClient = ReturnType<typeof drizzle<typeof schema>>;

const globalForDb = globalThis as unknown as {
  postgresClient?: postgres.Sql;
  drizzleDb?: DrizzleClient;
};

/**
 * Return a pooled Drizzle database instance configured with `prepare: false`
 * for compatibility with Supabase PgBouncer transaction pooling.
 */
export function getDb(): DrizzleClient {
  if (globalForDb.drizzleDb) {
    return globalForDb.drizzleDb;
  }

  const { DATABASE_URL } = getDatabaseEnv();
  const client =
    globalForDb.postgresClient ?? postgres(DATABASE_URL, { prepare: false });
  const db = drizzle(client, { schema });

  if (process.env.NODE_ENV !== "production") {
    globalForDb.postgresClient = client;
    globalForDb.drizzleDb = db;
  }

  return db;
}

/** Close the cached Postgres connection pool (used by CLI scripts like seed). */
export async function closeDb(): Promise<void> {
  if (globalForDb.postgresClient) {
    await globalForDb.postgresClient.end();
    globalForDb.postgresClient = undefined;
    globalForDb.drizzleDb = undefined;
  }
}

export * from "./schema";
