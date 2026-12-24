const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const { spawn, spawnSync } = require('node:child_process');
const { randomBytes, randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const assert = require('node:assert/strict');

const clean = path.resolve(process.argv[2]||path.join(__dirname,'..'));
const deps=path.resolve(process.argv[3]||clean);
const mysql = require(path.join(deps, 'node_modules/mysql2/promise'));

const basedir = process.env.MYSQL_BASE_DIR || 'C:/Program Files/MySQL/MySQL Server 8.0';
const bin = path.join(basedir, 'bin/mysqld.exe');
const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'readingapp-fs45-db-'));
const data = path.join(root, 'data');
const initFile = path.join(root, 'init.sql');
const rootPassword = randomBytes(24).toString('hex');
const password = randomBytes(24).toString('hex');
const db = 'readingapp_fs06_' + randomBytes(6).toString('hex');
const user = 'fs06_local';
const restore = 'readingapp_restore_' + randomBytes(5).toString('hex');
const common = ['--no-defaults', '--basedir=' + basedir, '--datadir=' + data];
async function port() {
  return new Promise((resolve, reject) => {
    const listener = net.createServer();
    listener.on('error', reject);
    listener.listen(0, '127.0.0.1', () => {
      const value = listener.address().port;
      listener.close(error => error ? reject(error) : resolve(value));
    });
  });
}
async function retry(fn, check, timeout = 90000) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    check();
    try { return await fn(); } catch (error) { last = error; }
    await delay(1000);
  }
  throw last || new Error('Timeout');
}
let dbProcess, apiProcess, dbPort, apiPort;
function start(exe, args, options, log) {
  const fd = fs.openSync(log, 'w');
  try {
    const child = spawn(exe, args, { ...options, windowsHide: true, stdio: ['ignore', fd, fd] });
    child.on('error', error => { child.spawnError = error; });
    return child;
  } finally { fs.closeSync(fd); }
}
function check(child, name) {
  if (child.spawnError) throw child.spawnError;
  if (child.exitCode !== null || child.signalCode !== null) throw new Error(name + ' exited before readiness');
}
async function kill(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null || !child.pid) return;
  child.kill();
  await Promise.race([new Promise(resolve => child.once('close', resolve)), delay(3000)]);
}
async function main() {
  console.log('Disposable data dir: ' + root);
  assert.equal(fs.existsSync(data), false);
  const init = spawnSync(bin, [...common, '--initialize-insecure', '--log-error=' + path.join(root, 'initialize.log')], { windowsHide: true, timeout: 120000, encoding: 'utf8' });
  if (init.status !== 0) throw new Error('MySQL initialize exit ' + init.status + '; logs in ' + root);
  console.log('MySQL initialized in new directory.');
  fs.writeFileSync(initFile,
    "ALTER USER 'root'@'localhost' IDENTIFIED BY '" + rootPassword + "';\n" +
    'CREATE DATABASE ' + db + ';\n' +
    'CREATE DATABASE ' + restore + ';\n' +
    "CREATE USER '" + user + "'@'127.0.0.1' IDENTIFIED BY '" + password + "';\n" +
    "GRANT ALL PRIVILEGES ON " + db + ".* TO '" + user + "'@'127.0.0.1';\n" +
    "GRANT ALL PRIVILEGES ON " + restore + ".* TO '" + user + "'@'127.0.0.1';\n"
  );
  dbPort = await port(); apiPort = await port();
  while (apiPort === dbPort) apiPort = await port();
  dbProcess = start(bin, [...common, '--port=' + dbPort, '--bind-address=127.0.0.1', '--mysqlx=0', '--log-bin-trust-function-creators=1', '--skip-name-resolve', '--secure-file-priv=NULL', '--init-file=' + initFile, '--log-error=' + path.join(root, 'mysql.log'), '--pid-file=' + path.join(root, 'mysql.pid')], { cwd: root }, path.join(root, 'mysql-output.log'));
  await retry(async () => {
    const conn = await mysql.createConnection({ allowPublicKeyRetrieval:true, host: '127.0.0.1', port: dbPort, database: db, user, password, connectTimeout: 2000 });
    try { const [rows] = await conn.query('SELECT DATABASE() AS name, VERSION() AS version'); assert.equal(rows[0].name, db); console.log('MySQL ready: ' + rows[0].version); } finally { await conn.end(); }
  }, () => check(dbProcess, 'MySQL'));
  fs.unlinkSync(initFile);
  const jwtSecret = randomBytes(32).toString('hex');
  apiProcess = start(process.execPath, [path.join(clean, 'dist/main.js')], { cwd: clean, env: {
    ...process.env, NODE_ENV:'production', APP_ENV:'development', SOCIAL_ENABLED:'true', COMMUNITY_ENABLED:process.env.HL_LOAD==='true'?'false':'true', TZ:'America/Sao_Paulo', NOTIFICATIONS_WORKER_ENABLED:'false', OPERATIONS_MONITOR_ENABLED:'false', DB_TLS_CA:'', DB_HOST:'127.0.0.1', DB_PORT:String(dbPort), DB_NAME:db, DB_USER:user, DB_PASSWORD:password, JWT_SECRET:jwtSecret, CORS_ORIGINS:'http://localhost:' + apiPort, PORT:String(apiPort),
  } }, path.join(root, 'backend.log'));
  const base = 'http://127.0.0.1:' + apiPort + '/api';
  await retry(async () => {
    const response = await fetch(base + '/health', { signal: AbortSignal.timeout(2000) });
    assert.equal(response.status, 200);
  }, () => check(apiProcess, 'Backend'));
  console.log('Backend compiled: health 200.');
  async function authRequest(route, status, method = 'GET', body, token, extraHeaders = {}) {
    const headers = { 'Content-Type': 'application/json', ...extraHeaders };
    if (token) headers.Authorization = 'Bearer ' + token;
    const response = await fetch(base + route, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(10000) });
    const text = await response.text();
    assert.equal(response.status, status, method + ' ' + route + ' returned ' + response.status + (response.status >= 500 ? ': ' + text : ''));
    return text ? JSON.parse(text) : undefined;
  }
  const conn = await mysql.createConnection({allowPublicKeyRetrieval:true,host:'127.0.0.1',port:dbPort,database:db,user,password});
  try {
    if(process.env.READING_GOALS_REGRESSION==='true'){
      await require('./reading-goals-contract.cjs').verifyReadingGoals(authRequest);
      const [[row]]=await conn.query('SELECT COUNT(*) total FROM migrations');
      assert.equal(Number(row.total),fs.readdirSync(path.join(clean,'dist/database/migrations')).filter(f=>f.endsWith('.js')).length);
      return;
    }
    if(process.env.MVP_FINAL_REGRESSION==='true'){
      const pwd='SyntheticMvpQA123!';
      const make=async(name)=>{const account=await authRequest('/auth/register',201,'POST',{name,email:randomUUID()+'@example.test',password:pwd});const book=await authRequest('/books',201,'POST',{title:'Civil date QA',author:'Tester',totalPages:120},account.access_token);return {account,book};};
      const a=await make('Calendar A'),b=await make('Calendar B');
      await require('./fs06-contract.cjs').verifyAtomicSessions(authRequest,{bookA:a.book,bookB:b.book,tokenA:a.account.access_token,tokenB:b.account.access_token},conn);
      await require('./fs07-contract.cjs').verifyReadingRules(authRequest,{bookA:a.book,tokenA:a.account.access_token});
      await kill(apiProcess);
      apiProcess=start(process.execPath,[path.join(clean,'dist/main.js')],{cwd:clean,env:{...process.env,NODE_ENV:'production',APP_ENV:'development',SOCIAL_ENABLED:'false',TZ:'UTC',NOTIFICATIONS_WORKER_ENABLED:'false',DB_HOST:'127.0.0.1',DB_PORT:String(dbPort),DB_NAME:db,DB_USER:user,DB_PASSWORD:password,JWT_SECRET:jwtSecret,CORS_ORIGINS:'http://localhost:'+apiPort,PORT:String(apiPort)}},path.join(root,'backend-reading-scope.log'));
      await retry(async()=>{assert.equal((await fetch(base+'/health',{signal:AbortSignal.timeout(2000)})).status,200);},()=>check(apiProcess,'Backend reading scope'));
      const c=await make('Reading-only QA');
      await require('./fs62-reading-scope.cjs').verifyReadingScope(authRequest,{token:c.account.access_token,bookId:c.book.id});
      const d=await make('UTC Dates A'),e=await make('UTC Dates B');
      await require('./fs06-contract.cjs').verifyAtomicSessions(authRequest,{bookA:d.book,bookB:e.book,tokenA:d.account.access_token,tokenB:e.account.access_token},conn);
      await require('./fs07-contract.cjs').verifyReadingRules(authRequest,{bookA:d.book,tokenA:d.account.access_token});
      const backup=path.join(root,'synthetic.enc');
      const env={...process.env,APP_ENV:'development',BACKUP_TEST_ONLY:'true',DB_HOST:'127.0.0.1',DB_PORT:String(dbPort),DB_NAME:db,DB_USER:user,DB_PASSWORD:password,BACKUP_KEY_HEX:randomBytes(32).toString('hex'),RESTORE_DB_NAME:restore,MYSQLDUMP_BIN:path.join(basedir,'bin/mysqldump.exe'),MYSQL_BIN:path.join(basedir,'bin/mysql.exe')};
      for(const action of ['backup','verify','restore-test']){
        const result=spawnSync(process.execPath,[path.join(__dirname,'backup-release.cjs'),action,backup],{env,stdio:'inherit',windowsHide:true,timeout:120000});
        assert.equal(result.status,0,'FS52 '+action);
      }
      for(const table of ['users','books','reading_sessions','insights','reviews','migrations']){
        const [[src]]=await conn.query('SELECT COUNT(*) n FROM '+db+'.'+table);
        const [[dst]]=await conn.query('SELECT COUNT(*) n FROM '+restore+'.'+table);
        assert.equal(src.n,dst.n,table);
      }
      console.log('FS52 encrypted dump, authentication, isolated restore, six table counts verified.');
      return;
    }
    const readingScope=process.env.HL_LOAD==='true';
    if(!readingScope)await require(path.resolve(__dirname,'fs44-social-contract.cjs')).verifySocial(authRequest,conn);
    const {JwtService}=require(path.join(deps,'node_modules/@nestjs/jwt'));const jwt=new JwtService({secret:jwtSecret});
    const result=await require(path.resolve(__dirname,'fs45-load.cjs')).runLoad({conn,base,readingScope,sign:payload=>jwt.sign(payload,{expiresIn:'10m'})});
    fs.writeFileSync(path.resolve(__dirname,readingScope?'../docs/HL50-local-measurement.json':'../docs/FS45-local-measurement.json'),JSON.stringify(result,null,2));
    for(const [route,stats] of Object.entries(result.routes)){assert.ok(stats.p95Ms<=500,route+' p95 exceeded 500 ms');assert.ok(stats.errorRate<0.01,route+' errors exceeded target');}
    const [migrations]=await conn.query('SELECT COUNT(*) total FROM migrations');assert.equal(Number(migrations[0].total),fs.readdirSync(path.join(clean,'dist/database/migrations')).filter(f=>f.endsWith('.js')).length);
    console.log(`${migrations[0].total} migrations applied.`);
  } finally { await conn.end(); }

}
main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(async () => {
  await kill(apiProcess);
  if (dbProcess && dbProcess.exitCode === null) {
    try {
      const conn = await mysql.createConnection({ allowPublicKeyRetrieval:true, host: '127.0.0.1', port: dbPort, user: 'root', password: rootPassword, connectTimeout: 2000 });
      try { await conn.query('SHUTDOWN'); } finally { await conn.end().catch(() => {}); }
      await Promise.race([new Promise(resolve => dbProcess.once('close', resolve)), delay(3000)]);
    } catch { /* The instance is disposable and was created by this script. */ }
    await kill(dbProcess);
  }
  if (fs.existsSync(initFile)) fs.unlinkSync(initFile);
  console.log('Disposable processes stopped; logs: ' + root);
});




