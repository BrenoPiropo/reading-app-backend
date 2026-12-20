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
    cwd: root, env: {...process.env, APP_ENV:"development", SOCIAL_ENABLED:process.argv.includes("--reading-scope")?"false":"true"}, stdio: 'inherit', windowsHide: true,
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
    const authRequest = async (route, status, method = 'GET', body, token, extraHeaders = {}) => {
      const headers = { 'Content-Type': 'application/json', ...extraHeaders };
      if (token) headers.Authorization = 'Bearer ' + token;
      const response = await fetch(base + route, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(10000) });
      assert.equal(response.status, status, method + ' ' + route);
      const text = await response.text();
      return text ? JSON.parse(text) : undefined;
    };
    if(process.argv.includes('--fs44-social')){
      const conn=await require('mysql2/promise').createConnection({host:process.env.DB_HOST,port:Number(process.env.DB_PORT),user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:process.env.DB_NAME});
      try{await require('./fs44-social-contract.cjs').verifySocial(authRequest,conn);}finally{await conn.end();}return;
    }
    if (process.argv.includes('--gamification-push')) {
      const options={host:process.env.DB_HOST,port:Number(process.env.DB_PORT),user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:process.env.DB_NAME};
      const conn=await require('mysql2/promise').createConnection(options);
      const {DataSource}=require('typeorm');
      const db=new DataSource({type:'mysql',host:options.host,port:options.port,username:options.user,password:options.password,database:options.database,timezone:'Z'});
      await db.initialize();
      try { await require('./fs16-fs18-contract.cjs').verifyGamificationPush(authRequest,conn,db,require('../dist/notifications/notifications.service.js').NotificationsService); }
      finally { await db.destroy();await conn.end(); }
      return;
    }
    if (process.argv.includes('--security-clubs')) {
      const conn = await require('mysql2/promise').createConnection({
        host: process.env.DB_HOST, port: Number(process.env.DB_PORT), user: process.env.DB_USER,
        password: process.env.DB_PASSWORD, database: process.env.DB_NAME,
      });
      try { await require('./fs12-fs15-contract.cjs').verifySecurity(authRequest, conn, process.env.JWT_SECRET); }
      finally { await conn.end(); }
      return;
    }
    const suffix = require('node:crypto').randomUUID();
    const password = 'SmokeFS02-test123!';
    const emailA = 'a-' + suffix + '@example.test';
    const emailB = 'b-' + suffix + '@example.test';
    const a = await authRequest('/auth/register', 201, 'POST', { name: 'Smoke A', email: emailA, password });
    const b = await authRequest('/auth/register', 201, 'POST', { name: 'Smoke B', email: emailB, password });
    const login = await authRequest('/auth/login', 200, 'POST', { email: emailA, password });
    const token = login.access_token;
    assert.ok(token && b.access_token);
    assert.equal(login.user.id, a.user.id);
    assert.equal(login.user.password, undefined);
    const profile = await authRequest('/auth/profile', 200, 'GET', undefined, token);
    assert.equal(profile.user.id, a.user.id);
    assert.equal(profile.user.password, undefined);
    const bookPayload = { title: 'Smoke FS02 ' + suffix, author: 'Test author', totalPages: 120, status: 'to_read' };
    await authRequest('/books', 400, 'POST', { ...bookPayload, userId: b.user.id }, token);
    const book = await authRequest('/books', 201, 'POST', bookPayload, token);
    assert.equal(book.userId, a.user.id);
    const shelf = await authRequest('/books', 200, 'GET', undefined, token);
    assert.ok(shelf.some(item => item.id === book.id));
    const otherShelf = await authRequest('/books', 200, 'GET', undefined, b.access_token);
    assert.ok(!otherShelf.some(item => item.id === book.id));
    await authRequest('/books/' + book.id, 404, 'GET', undefined, b.access_token);
    await authRequest('/books', 401, 'GET', undefined, 'invalid-token');
    console.log('Smoke FS-02: registration, login, profile, create/list, forged owner rejection, isolated accounts, invalid JWT.');
    if (process.argv.includes('--reading-scope')) {
      await require('./fs62-reading-scope.cjs').verifyReadingScope(authRequest, {token,bookId:book.id});
      return;
    }
    const bookB = await authRequest('/books', 201, 'POST', { ...bookPayload, title: 'Smoke FS03 B ' + suffix }, b.access_token);
    if (process.argv.includes('--data-policy')) {
      const conn=await require('mysql2/promise').createConnection({host:process.env.DB_HOST,port:Number(process.env.DB_PORT),user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:process.env.DB_NAME});
      try{await require('./fs30-data-contract.cjs').verifyDataPolicy(authRequest,{bookA:book,bookB,tokenA:token,tokenB:b.access_token,userA:a.user.id,userB:b.user.id,password},conn);}finally{await conn.end();}
      return;
    }
    if (process.argv.includes('--fs22-fs26')) {
      const conn=await require('mysql2/promise').createConnection({host:process.env.DB_HOST,port:Number(process.env.DB_PORT),user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:process.env.DB_NAME});
      try{await require('./fs22-fs26-contract.cjs').verifyFs22To26(authRequest,{bookA:book,tokenA:token,tokenB:b.access_token,userA:a.user.id,userB:b.user.id,suffix},conn);}finally{await conn.end();}
      return;
    }
    if (process.argv.includes('--history-order')) {
      const conn=await require('mysql2/promise').createConnection({host:process.env.DB_HOST,port:Number(process.env.DB_PORT),user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:process.env.DB_NAME});
      try { await require('./fs19-fs21-contract.cjs').verifyHistoryOrder(authRequest,{bookA:book,tokenA:token},conn); } finally { await conn.end(); }
      return;
    }
    if (process.argv.includes('--reading-notes')) {
      const conn = await require('mysql2/promise').createConnection({
        host: process.env.DB_HOST, port: Number(process.env.DB_PORT), user: process.env.DB_USER,
        password: process.env.DB_PASSWORD, database: process.env.DB_NAME,
      });
      try {
        await require('./fs10-fs11-contract.cjs').verifyContentLifecycle(authRequest, { bookA: book, bookB, tokenA: token, tokenB: b.access_token }, conn);
      } finally { await conn.end(); }
      return;
    }
    if (process.argv.includes('--book-catalog')) {
      await require('./fs09-contract.cjs').verifyBookCatalog(authRequest, { tokenA: token, tokenB: b.access_token, suffix });
      return;
    }
    if (process.argv.includes('--atomic-sessions')) {
      const conn = await require('mysql2/promise').createConnection({
        host: process.env.DB_HOST, port: Number(process.env.DB_PORT), user: process.env.DB_USER,
        password: process.env.DB_PASSWORD, database: process.env.DB_NAME,
      });
      try {
        await require('./fs06-contract.cjs').verifyAtomicSessions(authRequest, { bookA: book, bookB, tokenA: token, tokenB: b.access_token }, conn);
        await require('./fs07-contract.cjs').verifyReadingRules(authRequest, { bookA: book, tokenA: token });
      } finally { await conn.end(); }
      return;
    }
    if (process.argv.includes('--privacy-clubs')) {
      await require('./fs04-fs05-contract.cjs').verifyPrivacyClubs(authRequest, {
        bookA: book, bookB, tokenA: token, tokenB: b.access_token,
        userA: a.user.id, userB: b.user.id, suffix,
      });
      return;
    }
    await require('./fs03-contract.cjs').verifyOwnership(authRequest, {
      bookA: book, bookB, tokenA: token, tokenB: b.access_token, suffix,
    });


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
