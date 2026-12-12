import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
dotenv.config();

/**
 * Splits a MySQL script into individual executable statements,
 * handling DELIMITER directives, line comments (--), and string literals.
 */
function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let delimiter = ';';
  let current = '';
  let inSingleQuote = false;
  let inDoubleQuote = false;

  const lines = sql.split(/\r?\n/);

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (!inSingleQuote && !inDoubleQuote) {
      if (trimmed === '' || trimmed.startsWith('--')) {
        continue;
      }
      const delimMatch = trimmed.match(/^DELIMITER\s+(\S+)$/i);
      if (delimMatch) {
        if (current.trim()) {
          statements.push(current.trim());
          current = '';
        }
        delimiter = delimMatch[1];
        continue;
      }
    }

    const line = rawLine + '\n';
    let i = 0;
    while (i < line.length) {
      const ch = line[i];

      if (inSingleQuote) {
        current += ch;
        if (ch === '\\' && i + 1 < line.length) {
          current += line[i + 1];
          i += 2;
          continue;
        }
        if (ch === "'") {
          if (line[i + 1] === "'") {
            current += "'";
            i += 2;
            continue;
          }
          inSingleQuote = false;
        }
        i += 1;
        continue;
      }

      if (inDoubleQuote) {
        current += ch;
        if (ch === '\\' && i + 1 < line.length) {
          current += line[i + 1];
          i += 2;
          continue;
        }
        if (ch === '"') {
          inDoubleQuote = false;
        }
        i += 1;
        continue;
      }

      if (ch === "'") {
        inSingleQuote = true;
        current += ch;
        i += 1;
        continue;
      }

      if (ch === '"') {
        inDoubleQuote = true;
        current += ch;
        i += 1;
        continue;
      }

      if (line.startsWith(delimiter, i)) {
        const stmt = current.trim();
        if (stmt) {
          statements.push(stmt);
        }
        current = '';
        i += delimiter.length;
        continue;
      }

      current += ch;
      i += 1;
    }
  }

  const tail = current.trim();
  if (tail) {
    statements.push(tail);
  }

  return statements;
}

async function runSqlFile(conn: mysql.Connection, filePath: string): Promise<void> {
  const fullPath = path.resolve(process.cwd(), filePath);
  const content = fs.readFileSync(fullPath, 'utf8');
  const statements = splitSqlStatements(content);

  console.log(`Running ${filePath} (${statements.length} statements)...`);
  for (const stmt of statements) {
    await conn.query(stmt);
  }
  console.log(`Completed ${filePath}.`);
}

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL is not set in .env.local or environment.');
  }

  const conn = await mysql.createConnection({
    uri: url,
    ssl: { rejectUnauthorized: false },
  });

  try {
    await runSqlFile(conn, 'db/schema.sql');
    await runSqlFile(conn, 'db/logic.sql');

    if (process.argv.includes('--seed')) {
      const [rows] = await conn.query<mysql.RowDataPacket[]>(
        'SELECT COUNT(*) AS cnt FROM Users'
      );
      if (Number(rows[0]?.cnt ?? 0) === 0) {
        await runSqlFile(conn, 'db/seed.sql');
      } else {
        console.log('Skipping db/seed.sql (Users table already has rows).');
      }
    }
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
