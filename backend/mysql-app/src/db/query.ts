import type { Pool, PoolConnection, RowDataPacket, ResultSetHeader } from "mysql2/promise";
import { pool } from "./pool.js";

/** Values allowed as SQL placeholders (?). */
export type SqlParam = string | number | boolean | Date | null;

/**
 * Where a statement runs: the pool (any free connection, auto-commit) or one connection inside a transaction.
 * Inside withTransaction every statement MUST use the transaction's connection: a statement sent through
 * the pool runs on another connection, outside the transaction, and cannot see its uncommitted rows.
 */
export type Db = Pool | PoolConnection;

/**
 * Runs a SELECT and returns the rows typed as Row.
 * Constraint: Row must be an object type (one row = one object), so query<string> is rejected.
 */
export async function query<Row extends object>(sql: string, params: SqlParam[] = [], db: Db = pool): Promise<Row[]> {
  const [rows] = await db.execute<RowDataPacket[]>(sql, params);
  return rows as Row[];
}

/** Runs INSERT / UPDATE / DELETE and returns the result header (affectedRows, insertId). */
export async function exec(sql: string, params: SqlParam[] = [], db: Db = pool): Promise<ResultSetHeader> {
  const [result] = await db.execute<ResultSetHeader>(sql, params);
  return result;
}
