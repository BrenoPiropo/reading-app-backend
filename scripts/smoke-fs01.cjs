// Only run with the disposable database explicitly provisioned by Backend CI.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

const required = {
  GITHUB_ACTIONS: 'true', CI: 'true', NODE_ENV: 'production',
  DB_HOST: '127.0.0.1', DB_PORT: '3306', DB_NAME: 'readingapp_fs01_ci',
  DB_USER: 'fs01_ci', DB_PASSWORD: 'fs01_ci_password_only', PORT: '3100',
};
for (const [key, value] of Object.entries(required)) {
  if (process.env[key] !== value) {
    console.error(`Smoke FS-01 refused: ${key} does not match the disposable CI environment.`);
    process.exit(1);
  }
}

async function main() {
  const root = path.resolve(__dirname, '..');
  const child = spawn(process.execPath, [path.join(root, 'dist', 'main.js')], {
    cwd: root, env: process.env, stdio: 'inherit', windowsHide: true,
  });
  let spawnError;
  child.on('error', error => { spawnError = error; });
  try {
    const base = 'http://127.0.0.1:3100/api';
    const deadline = Date.now() + 90000;
    let health;
    while (Date.now() < deadline) {
      if (spawnError) throw spawnError;
      if (child.exitCode !== null || child.signalCode !== null) throw new Error('Backend exited before becoming healthy.');
      try {
        const response = await fetch(`${base}/health`, { signal: AbortSignal.timeout(2000) });
        if (response.status === 200) { health = await response.json(); break; }
      } catch { /* The backend may still be connecting/migrating. */ }
      await delay(1000);
    }
    assert.ok(health, 'Backend did not return HTTP 200 before the timeout.');
    assert.equal(health.status, 'ok');
    assert.ok(Number.isFinite(Date.parse(health.timestamp)));
    const protectedRoute = await fetch(`${base}/books`, { signal: AbortSignal.timeout(5000) });
    assert.equal(protectedRoute.status, 401, 'Books must require JWT.');
    console.log('Smoke FS-01: health 200, protected books 401.');
  } finally {
    if (child.exitCode === null && child.signalCode === null && child.pid) {
      child.kill('SIGTERM');
      const timer = setTimeout(() => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); }, 5000);
      timer.unref();
      child.once('close', () => clearTimeout(timer));
    }
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
