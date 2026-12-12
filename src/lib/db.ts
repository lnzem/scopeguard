import mysql, { Pool, PoolConnection, PoolOptions, RowDataPacket, ResultSetHeader } from 'mysql2/promise';

declare global {
  var __scopeguardPool: Pool | undefined;
}

function createPool(): Pool {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL environment variable is not set.');
  }

  const options: PoolOptions = {
    uri: url,
    connectionLimit: 3,
    ssl: { rejectUnauthorized: false },
    namedPlaceholders: false,
  };

  return mysql.createPool(options);
}

export function getPool(): Pool {
  if (!globalThis.__scopeguardPool) {
    globalThis.__scopeguardPool = createPool();
  }
  return globalThis.__scopeguardPool;
}

export async function query<T extends RowDataPacket[] = RowDataPacket[]>(
  sql: string,
  params: Parameters<Pool['query']>[1] = []
): Promise<T> {
  const [rows] = await getPool().query<T>(sql, params);
  return rows;
}

export async function execute(
  sql: string,
  params: Parameters<Pool['execute']>[1] = []
): Promise<ResultSetHeader> {
  const [result] = await getPool().execute<ResultSetHeader>(sql, params);
  return result;
}

export async function withTransaction<T>(
  fn: (conn: PoolConnection) => Promise<T>
): Promise<T> {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}
