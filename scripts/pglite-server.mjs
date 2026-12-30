/**
 * A Postgres-compatible database for local development.
 *
 * PGlite is Postgres compiled to WebAssembly, and pglite-socket exposes it over
 * the real Postgres wire protocol, so Prisma connects to it exactly as it would
 * connect to a server install. Nothing in the application knows the difference.
 * In any other environment, point DATABASE_URL at a real Postgres and skip this.
 */
import { mkdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const dataDir = process.env.PGLITE_DATA_DIR ?? '.pglite';
const port = Number(process.env.PGLITE_PORT ?? 55432);

mkdirSync(dataDir, { recursive: true });

const db = await PGlite.create(dataDir);
const server = new PGLiteSocketServer({ db, port, host: '127.0.0.1' });
await server.start();

console.log(`[db] listening on postgresql://postgres:postgres@127.0.0.1:${port}/postgres`);

async function shutdown() {
  await server.stop();
  await db.close();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
