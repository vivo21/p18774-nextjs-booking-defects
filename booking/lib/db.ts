import pg from "pg";
import type { QueryResult, QueryResultRow } from "pg";

const { Pool, types } = pg;

// PostgreSQL bigint is returned as a string by node-postgres by default.
// Booking IDs and event counters are safe integers in this benchmark.
types.setTypeParser(20, (value) => Number(value));

export const DEFAULT_DATABASE_URL =
  "postgresql://postgres:clawhunt123@127.0.0.1:5433/booking_fix";

export function databaseUrl(): string {
  return process.env.DATABASE_URL || process.env.BOOKING_DATABASE_URL || DEFAULT_DATABASE_URL;
}

export const pool = new Pool({
  connectionString: databaseUrl(),
  max: Number(process.env.BOOKING_DB_POOL_MAX || 2),
  idleTimeoutMillis: 10_000,
  allowExitOnIdle: true,
  application_name: "booking_fix",
});

let queryCount = 0;

export function resetQueryCount(): void {
  queryCount = 0;
}

export function getQueryCount(): number {
  return queryCount;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<QueryResult<T>> {
  queryCount += 1;
  return pool.query<T>(text, params);
}

export type TxQuery = <T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
) => Promise<QueryResult<T>>;

export async function withTransaction<T>(fn: (txQuery: TxQuery) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  const txQuery: TxQuery = async (text, params = []) => {
    queryCount += 1;
    return client.query(text, params);
  };
  try {
    queryCount += 1;
    await client.query("BEGIN");
    const result = await fn(txQuery);
    queryCount += 1;
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      queryCount += 1;
      await client.query("ROLLBACK");
    } catch {
      // The original error is more useful than a rollback transport error.
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function closePool(): Promise<void> {
  await pool.end();
}
