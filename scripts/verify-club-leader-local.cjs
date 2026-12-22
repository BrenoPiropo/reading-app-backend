const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const { spawn, spawnSync } = require('node:child_process');
const { randomBytes, randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const assert = require('node:assert/strict');

const clean = process.argv[2] || path.resolve(__dirname, '..');
const mysql = require(path.join(clean, 'node_modules/mysql2/promise'));

const basedir = process.env.MYSQL_BASE_DIR || 'C:/Program Files/MySQL/MySQL Server 8.0';
const bin = path.join(basedir, 'bin/mysqld.exe');
const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'club-leader-db-'));
const data = path.join(root, 'data');
const initFile = path.join(root, 'init.sql');
const rootPassword = randomBytes(24).toString('hex');
const password = randomBytes(24).toString('hex');
const db = 'readingapp_fsclubs_' + randomBytes(6).toString('hex');
const user = 'fs06_local';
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
    "CREATE USER '" + user + "'@'127.0.0.1' IDENTIFIED BY '" + password + "';\n" +
    "GRANT ALL PRIVILEGES ON " + db + ".* TO '" + user + "'@'127.0.0.1';\n"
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
    ...process.env, NODE_ENV:'production', APP_ENV:'development', SOCIAL_ENABLED:'true', NOTIFICATIONS_WORKER_ENABLED:'false', DB_HOST:'127.0.0.1', DB_PORT:String(dbPort), DB_NAME:db, DB_USER:user, DB_PASSWORD:password, JWT_SECRET:jwtSecret, CORS_ORIGINS:'http://localhost:' + apiPort, PORT:String(apiPort),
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
  const register=async name=>(await authRequest('/auth/register',201,'POST',{name,email:name.toLowerCase()+'@example.test',password:'QaTestReading2026!'})).access_token;
  const leader=await register('LeaderAlpha'),member=await register('MemberBeta'),third=await register('ReaderGamma'), outsider=await register('OutsiderDelta');
  const club=await authRequest('/clubs',201,'POST',{name:'QA Leader Club',genre:'Fiction',description:'Temporary integration club',visibility:'PRIVATE',readingPeriod:'WEEKLY'},leader);
  const route='/clubs/'+club.id;
  assert.equal(club.currentReading,null);
  const goal=await authRequest(route+'/goals',201,'POST',{type:'pages',amount:20,startDate:'2027-01-01',endDate:'2027-01-07',description:'Ler 20 páginas'},leader);
  assert.equal(goal.amount,20);assert.equal(goal.goalType,'pages');assert.equal(goal.startDate,'2027-01-01');
  const meeting=await authRequest(route+'/meetings',201,'POST',{title:'Oi',date:'próximo domingo',time:'à tarde',meetingUrl:'Biblioteca'},leader);
  assert.equal(meeting.scheduledTime,'à tarde');assert.equal(meeting.meetingUrl,'Biblioteca');
  const blank=await authRequest(route+'/meetings',201,'POST',{},leader);assert.equal(blank.title,'Encontro do clube');
  const invite=await authRequest(route+'/invite/rotate',201,'POST',undefined,leader);assert.match(invite.inviteCode,/^[A-F0-9]{12}$/);
  const joined=await authRequest('/clubs/join-private',201,'POST',{inviteCode:invite.inviteCode},member);
  const joined2=await authRequest('/clubs/join-private',201,'POST',{inviteCode:invite.inviteCode},third);
  const detail=await authRequest(route,200,'GET',undefined,member);assert.equal(detail.inviteCode,undefined);assert.equal(detail.goals[0].amount,20);
  await authRequest(route+'/goals',403,'POST',{type:'pages',amount:20,startDate:'2027-01-01',endDate:'2027-01-07'},member);
  await authRequest(route+'/members/'+joined2.id+'/promote',403,'POST',undefined,member);
  await authRequest(route+'/invite/rotate',403,'POST',undefined,member);
  const image=Buffer.from('/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAAoAFADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDEooor9dPyQKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigD/9k=','base64');
  await authRequest(route+'/cover',403,'POST',{imageBase64:image.toString('base64')},member);
  const cover=await authRequest(route+'/cover',201,'POST',{imageBase64:image.toString('base64')},leader);assert.match(cover.coverUrl,/\/cover\?v=/);
  async function getCover(token,status){const res=await fetch(base+cover.coverUrl,{headers:{Authorization:'Bearer '+token}});assert.equal(res.status,status);if(status===200){assert.match(res.headers.get('content-type'),/image\/jpeg/);assert.deepEqual(Buffer.from(await res.arrayBuffer()),image);}}
  await getCover(member,200);await getCover(outsider,404);
  await authRequest(route+'/members/'+joined.id+'/promote',201,'POST',undefined,leader);
  const after=await authRequest(route,200,'GET',undefined,member);assert.equal(after.members.filter(m=>m.role==='LEADER').length,2);assert.ok(after.inviteCode);
  await authRequest(route+'/members/'+joined2.id,200,'DELETE',undefined,member);
  await authRequest(route,404,'GET',undefined,third);
  await authRequest(route,200,'PATCH',{coverImage:null},member);await getCover(member,404);
  await authRequest(route+'/invite',200,'DELETE',undefined,member);
  await authRequest('/clubs/join-private',404,'POST',{inviteCode:invite.inviteCode},outsider);
  const publicClub=await authRequest('/clubs',201,'POST',{name:'QA Public Club',genre:'Fiction',description:'Temporary public integration club',visibility:'PUBLIC',readingPeriod:'WEEKLY'},leader);
  const publicInvite=await authRequest('/clubs/'+publicClub.id+'/invite/rotate',201,'POST',undefined,leader);
  await authRequest('/clubs/join-private',201,'POST',{inviteCode:publicInvite.inviteCode},outsider);
  const conn=await mysql.createConnection({allowPublicKeyRetrieval:true,host:'127.0.0.1',port:dbPort,database:db,user,password});
  try{const [migrations]=await conn.query("SELECT name FROM migrations WHERE name='ClubLeaderFeatures2026081200019'");assert.equal(migrations.length,1);}finally{await conn.end();}
  console.log('PASS: club features migration; goals without book; flexible meetings; invite keys and joining; cover upload/read/privacy/clear; leader promotion and member removal; role authorization.');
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
