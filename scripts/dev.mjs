/**
 * One command for the whole local stack: database, API, web.
 * Ctrl-C stops all three.
 */
import { spawn } from 'node:child_process';
import { connect } from 'node:net';

const DATABASE_URL =
  process.env.DATABASE_URL ??
  'postgresql://postgres:postgres@127.0.0.1:55432/postgres?connection_limit=1';
const API_PORT = process.env.API_PORT ?? '3001';
const children = [];

function run(command, args, env) {
  const child = spawn(command, args, {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL, API_PORT, ...env },
  });
  children.push(child);
  return child;
}

function waitForPort(port, timeoutMs = 30_000) {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const socket = connect({ port: Number(port), host: '127.0.0.1' });
      socket.once('connect', () => {
        socket.destroy();
        resolve();
      });
      socket.once('error', () => {
        socket.destroy();
        if (Date.now() - startedAt > timeoutMs) reject(new Error(`Port ${port} never opened`));
        else setTimeout(attempt, 250);
      });
    };
    attempt();
  });
}

function shutdown(code) {
  for (const child of children) child.kill('SIGTERM');
  process.exit(code);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

run(process.execPath, ['scripts/pglite-server.mjs']);
await waitForPort(55432);
console.log('[dev] database up');

run('pnpm', ['--filter', '@dar/api', 'start'], { DATABASE_URL });
run('pnpm', ['--filter', '@dar/web', 'dev'], { API_BASE_URL: `http://127.0.0.1:${API_PORT}` });

await waitForPort(Number(API_PORT));
console.log('[dev] api up');
console.log(`[dev] open http://localhost:3000/t/devtable12`);
