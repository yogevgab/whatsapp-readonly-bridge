import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { mkdirSync, readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import * as schema from './schema.js';

export type DrizzleDB = ReturnType<typeof createDb>;

export function createDb(dbPath: string) {
  if (dbPath !== ':memory:') {
    mkdirSync(dirname(dbPath), { recursive: true });
  }
  const sqlite = new Database(dbPath);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');

  // Run migrations
  const migrationsDir = join(dirname(fileURLToPath(import.meta.url)), 'migrations');
  const migrationSql = readFileSync(join(migrationsDir, '0001_initial.sql'), 'utf8');
  sqlite.exec(migrationSql);

  return drizzle(sqlite, { schema });
}
