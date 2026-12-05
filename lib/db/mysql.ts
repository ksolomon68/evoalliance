import mysql from "mysql2/promise";

const globalForDb = globalThis as unknown as {
  mysqlPool?: mysql.Pool;
};

export const pool =
  globalForDb.mysqlPool ??
  mysql.createPool({
    host: process.env.MYSQL_HOST || "localhost",
    user: process.env.MYSQL_USER || "evoalliance_app",
    password: process.env.MYSQL_PASSWORD || "",
    database: process.env.MYSQL_DATABASE || "evoalliance_dev",
    port: parseInt(process.env.MYSQL_PORT || "3306", 10),
    waitForConnections: true,
    connectionLimit: 10,
    connectTimeout: 4000,
    queueLimit: 0,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.mysqlPool = pool;
}

export async function query<T = any>(
  sql: string,
  params?: any[]
): Promise<T[]> {
  const [rows] = await pool.query(sql, params);
  return rows as T[];
}

export async function safeQuery<T = any>(
  sql: string,
  params?: any[],
  fallback: T[] = []
): Promise<{ rows: T[]; dbAvailable: boolean }> {
  try {
    const rows = await query<T>(sql, params);
    return { rows, dbAvailable: true };
  } catch {
    return { rows: fallback, dbAvailable: false };
  }
}

export async function queryOne<T = any>(
  sql: string,
  params?: any[]
): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

export async function safeQueryOne<T = any>(
  sql: string,
  params?: any[]
): Promise<{ row: T | null; dbAvailable: boolean }> {
  try {
    const row = await queryOne<T>(sql, params);
    return { row, dbAvailable: true };
  } catch {
    return { row: null, dbAvailable: false };
  }
}

export async function execute(
  sql: string,
  params?: any[]
): Promise<mysql.ResultSetHeader> {
  const [result] = await pool.execute(sql, params);
  return result as mysql.ResultSetHeader;
}

export async function transaction<T>(
  callback: (connection: mysql.PoolConnection) => Promise<T>
): Promise<T> {
  const connection = await pool.getConnection();
  await connection.beginTransaction();
  try {
    const result = await callback(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
