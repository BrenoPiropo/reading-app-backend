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
const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'reading-ranking-db-'));
const data = path.join(root, 'data');
const initFile = path.join(root, 'init.sql');
const rootPassword = randomBytes(24).toString('hex');
const password = randomBytes(24).toString('hex');
const db = 'readingapp_fsrank_' + randomBytes(6).toString('hex');
const restore='readingapp_restore_'+randomBytes(6).toString('hex');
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
    "GRANT ALL PRIVILEGES ON " + db + ".* TO '" + user + "'@'127.0.0.1';\n" +
    'CREATE DATABASE ' + restore + ';\n' +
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
  const apiEnv={
    ...process.env, NODE_ENV:'production', APP_ENV:'development', SOCIAL_ENABLED:'true', COMMUNITY_ENABLED:'false', NOTIFICATIONS_WORKER_ENABLED:'false', OPERATIONS_MONITOR_ENABLED:'false', DB_TLS_CA:'', DB_HOST:'127.0.0.1', DB_PORT:String(dbPort), DB_NAME:db, DB_USER:user, DB_PASSWORD:password, JWT_SECRET:jwtSecret, CORS_ORIGINS:'http://localhost:' + apiPort, PORT:String(apiPort),
  };
  apiProcess = start(process.execPath, [path.join(clean, 'dist/main.js')], { cwd: clean, env:apiEnv }, path.join(root, 'backend.log'));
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
  const endpoint='/gamification/reading-ranking',participation=endpoint+'/participation';
  const register=async name=>(await authRequest('/auth/register',201,'POST',{name,email:name.toLowerCase()+'@example.test',password:'QaTestReading2026!'}));
  const a=await register('ReaderAlpha'),b=await register('ReaderBeta'),c=await register('ReaderGamma');
  const A=a.access_token,B=b.access_token,C=c.access_token;
  await authRequest(endpoint,401);
  await authRequest('/feed/page',403,'GET',undefined,A);
  await authRequest('/gamification/leaderboard',403,'GET',undefined,A);
  await authRequest('/clubs/page',200,'GET',undefined,A);
  await authRequest('/users/me/privacy',403,'PATCH',{publicProfile:true},A);
  await authRequest(participation,400,'PATCH',{participating:'true'},A);
  await authRequest(participation,400,'PATCH',{participating:true,userId:b.user.id},A);
  const book=async(token,title)=>await authRequest('/books',201,'POST',{title,author:'QA Author',totalPages:120},token);
  const a1=await book(A,'Alpha book'),b1=await book(B,'Beta book'),c1=await book(C,'Private book');
  const day=(await authRequest('/users/me/reading-goals',200,'GET',undefined,A)).today;
  const session=async(token,bookId,startPage,endPage)=>await authRequest('/sessions',201,'POST',{bookId,startPage,endPage,readAt:day},token);
  await session(A,a1.id,1,40);await session(A,a1.id,20,60);const bsession=await session(B,b1.id,1,60);await session(C,c1.id,1,90);
  let rank=await authRequest(endpoint,200,'GET',undefined,A);assert.deepEqual(rank.rows,[]);assert.deepEqual(rank.me,{participating:false,pages:60,position:null});
  await authRequest(participation,200,'PATCH',{participating:true},A);await authRequest(participation,200,'PATCH',{participating:true},B);
  rank=await authRequest(endpoint,200,'GET',undefined,C);assert.equal(rank.rows.length,2);assert.deepEqual(rank.rows.map(r=>r.pages),[60,60]);assert.deepEqual(rank.rows.map(r=>r.position),[1,1]);assert.deepEqual(rank.me,{participating:false,pages:90,position:null});assert.ok(rank.rows.every(r=>Object.keys(r).sort().join(',')==='id,name,pages,position'));
  rank=await authRequest(endpoint+'?limit=1',200,'GET',undefined,B);assert.equal(rank.rows.length,1);assert.equal(rank.me.position,1);
  await authRequest('/sessions/'+bsession.id,200,'PATCH',{endPage:30},B);
  rank=await authRequest(endpoint,200,'GET',undefined,B);assert.deepEqual(rank.rows.map(r=>r.pages),[60,30]);assert.equal(rank.me.position,2);
  await authRequest(participation,200,'PATCH',{participating:false},A);
  rank=await authRequest(endpoint,200,'GET',undefined,B);assert.equal(rank.rows.length,1);assert.equal(rank.me.position,1);
  rank=await authRequest(endpoint,200,'GET',undefined,A);assert.deepEqual(rank.me,{participating:false,pages:60,position:null});
  // Reader profiles: membership, explicit consent, validated multipart, and private shelf.
  const profile='/users/'+a.user.id+'/profile',own='/users/'+a.user.id;
  await authRequest(profile,401);
  await authRequest(profile,404,'GET',undefined,C);
  await authRequest(own,403,'PATCH',{bio:'forbidden'},C);
  await authRequest(own,400,'PATCH',{bio:'x'.repeat(251)},A);
  await authRequest(own,400,'PATCH',{avatarUrl:'https://example.test/x.jpg'},A);
  const edited=await authRequest(own,200,'PATCH',{bio:'Leitor de teste'},A);assert.equal(edited.bio,'Leitor de teste');
  const club=await authRequest('/clubs',201,'POST',{name:'QA Profiles Club',genre:'Fiction',description:'Temporary membership test club',visibility:'PUBLIC',readingPeriod:'WEEKLY'},A);
  let directory=await authRequest('/clubs/page',200,'GET',undefined,B);assert.equal(directory.items.find(x=>x.id===club.id).isMember,false);
  directory=await authRequest('/clubs/page',200,'GET',undefined,A);assert.equal(directory.items.find(x=>x.id===club.id).isMember,true);
  await authRequest('/clubs/'+club.id+'/join',201,'POST',undefined,B);
  directory=await authRequest('/clubs/page',200,'GET',undefined,B);assert.equal(directory.items.find(x=>x.id===club.id).isMember,true);
  directory=await authRequest('/clubs/mine/page',200,'GET',undefined,B);assert.equal(directory.items.find(x=>x.id===club.id).isMember,true);
  const basic=await authRequest(profile,200,'GET',undefined,B);assert.equal(basic.bio,'Leitor de teste');assert.equal(basic.goals,null);assert.equal(basic.totalXp,null);assert.equal(basic.currentStreak,null);assert.ok(!('email' in basic)&&!('password' in basic));
  await authRequest(profile+'/books?status=reading',404,'GET',undefined,B);
  const settings='/users/me/profile-settings';
  await authRequest(settings,400,'PATCH',{bio:'Nao salvar',publicProfile:true,avatarBase64:'bad'},A);
  assert.equal((await authRequest(profile,200,'GET',undefined,A)).bio,'Leitor de teste');
  await authRequest(settings,200,'PATCH',{bio:'Leitor atualizado',publicProfile:false},A);
  assert.equal((await authRequest(profile,200,'GET',undefined,B)).bio,'Leitor atualizado');
  await authRequest('/users/'+a.user.id+'/report',201,'POST',{reason:'spam'},B);
  await authRequest('/users/'+a.user.id+'/report',201,'POST',{reason:'spam'},B);
  const msg=await authRequest('/clubs/'+club.id+'/messages',201,'POST',{content:'QA moderacao'},A);
  await authRequest('/users/'+a.user.id+'/report',201,'POST',{reason:'inappropriate',messageId:msg.id},B);
  await authRequest('/users/'+a.user.id+'/block',201,'POST',undefined,B);
  await authRequest(profile,404,'GET',undefined,B);
  const messages=await authRequest('/clubs/'+club.id+'/messages/page',200,'GET',undefined,B);assert.ok(!messages.items.some(m=>m.id===msg.id));
  const blocks=await authRequest('/users/me/blocks',200,'GET',undefined,B);assert.ok(blocks.some(r=>r.id===a.user.id));
  await authRequest('/users/'+a.user.id+'/block',200,'DELETE',undefined,B);
  await authRequest(profile,200,'GET',undefined,B);
  assert.equal((await authRequest(endpoint+'?period=weekly',200,'GET',undefined,B)).period,'weekly');
  assert.equal((await authRequest(endpoint+'?period=monthly',200,'GET',undefined,B)).period,'monthly');
  const image=Buffer.from('/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAAoAFADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDEooor9dPyQKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigD/9k=','base64');
  async function upload(bytes,type,expected){
    const form=new FormData();form.append('file',new Blob([bytes],{type}),'avatar.jpg');
    const response=await fetch(base+'/users/me/avatar',{method:'POST',headers:{Authorization:'Bearer '+A},body:form});
    const raw=await response.text();assert.equal(response.status,expected,'avatar '+raw);return JSON.parse(raw);
  }
  await upload(Buffer.from('bad'),'image/jpeg',400);
  await upload(image,'image/png',400);
  await upload(Buffer.alloc(300001),'image/jpeg',413);
  const uploaded=await upload(image,'image/jpeg',201);assert.match(uploaded.avatarUrl,/^\/users\/\d+\/avatar\?v=/);
  const avatar=async(token,status)=>{const response=await fetch(base+uploaded.avatarUrl,{headers:{Authorization:'Bearer '+token}});assert.equal(response.status,status);if(status===200){assert.match(response.headers.get('content-type'),/image\/jpeg/);assert.deepEqual(Buffer.from(await response.arrayBuffer()),image);}};
  await avatar(B,200);await avatar(C,404);
  await authRequest('/users/me/profile-visibility',400,'PATCH',{publicProfile:'true'},A);
  await authRequest('/users/me/profile-visibility',200,'PATCH',{publicProfile:true},A);
  const published=await authRequest(profile,200,'GET',undefined,C);assert.equal(published.avatarUrl,uploaded.avatarUrl);assert.equal(published.currentStreak,1);assert.equal(published.goals.length,3);assert.ok(!('email' in published));
  await avatar(C,200);
  const desired=await authRequest(profile+'/books?status=to_read',200,'GET',undefined,C);
  const reading=await authRequest(profile+'/books?status=reading',200,'GET',undefined,C);
  assert.equal(desired.items.length+reading.items.length,1);
  await authRequest(profile+'/books?status=constructor',400,'GET',undefined,C);
  await authRequest('/users/me/profile-visibility',200,'PATCH',{publicProfile:false},A);
  await authRequest(profile,404,'GET',undefined,C);await avatar(C,404);
  await authRequest(profile+'/books?status=reading',404,'GET',undefined,B);
  await authRequest(own,200,'PATCH',{avatarUrl:null},A);await avatar(B,404);
  // HL-03/04/05/06/09: real HTTP and real DB, synthetic identities only.
  const rotated=await authRequest('/auth/refresh',200,'POST',{token:c.refresh_token});
  await authRequest('/auth/refresh',401,'POST',{token:c.refresh_token});
  await authRequest('/auth/profile',401,'GET',undefined,rotated.access_token);
  const passwordForQa='QaTestReading2026!';
  const resetToken=randomBytes(32).toString('hex'),verifyToken=randomBytes(32).toString('hex');
  const digest=t=>require('node:crypto').createHash('sha256').update(t).digest('hex');
  const control=await mysql.createConnection({allowPublicKeyRetrieval:true,host:'127.0.0.1',port:dbPort,database:db,user,password});
  try{
    await control.query("INSERT INTO account_tokens(hash,user_id,purpose,email,auth_version,expires_at) SELECT ?,id,'verify',email,auth_version,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 30 MINUTE) FROM users WHERE id=?",[digest(verifyToken),c.user.id]);
    await control.query("INSERT INTO account_tokens(hash,user_id,purpose,email,auth_version,expires_at) SELECT ?,id,'reset',email,auth_version,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 30 MINUTE) FROM users WHERE id=?",[digest(resetToken),c.user.id]);
  }finally{await control.end();}
  await authRequest('/auth/verify-email',204,'POST',{token:verifyToken});
  await authRequest('/auth/verify-email',401,'POST',{token:verifyToken});
  await authRequest('/auth/reset-password',204,'POST',{token:resetToken,password:passwordForQa});
  await authRequest('/auth/reset-password',401,'POST',{token:resetToken,password:passwordForQa});
  const logged=await authRequest('/auth/login',200,'POST',{email:'readergamma@example.test',password:passwordForQa});
  assert.equal((await authRequest('/auth/profile',200,'GET',undefined,logged.access_token)).user.emailVerified,true);
  await authRequest('/users/'+c.user.id,403,'DELETE',{currentPassword:'not-correct'},logged.access_token);
  await authRequest('/users/'+c.user.id,200,'DELETE',{currentPassword:passwordForQa},logged.access_token);
  await authRequest('/auth/profile',401,'GET',undefined,logged.access_token);
  await authRequest('/books/'+c1.id,404,'GET',undefined,A);
  const tooBig=await fetch(base+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'reader@example.test',password:'x'.repeat(1100000)})});
  assert.equal(tooBig.status,413,'bounded body must return 413');
  const conn=await mysql.createConnection({allowPublicKeyRetrieval:true,host:'127.0.0.1',port:dbPort,database:db,user,password});
  try{const [migrations]=await conn.query('SELECT COUNT(*) total FROM migrations');assert.equal(Number(migrations[0].total),22);const [photos]=await conn.query('SELECT COUNT(*) total FROM user_avatars');assert.equal(Number(photos[0].total),0);}finally{await conn.end();}
  console.log('PASS: migrations, authorization, avatar validation, refresh replay, recovery token replay, deletion and body limit.');
  // Keep a real, synthetic avatar in the backup and verify the restored binary bytes.
  await upload(image,'image/jpeg',201);
  for(let i=0;i<4;i++)await authRequest('/auth/login',401,'POST',{email:'nonexistent@example.test',password:passwordForQa});
  await authRequest('/auth/login',429,'POST',{email:'nonexistent@example.test',password:passwordForQa});
  console.log('PASS: login throttling returns 429 after the configured limit.');
  // HL-19: encrypted backup and actual restore to a fresh schema on the disposable instance.
  const restoreStart=Date.now();
  const admin=await mysql.createConnection({allowPublicKeyRetrieval:true,host:'127.0.0.1',port:dbPort,user,password});
  try{
    const backup=path.join(root,'hl19.enc'),exe=path.join(basedir,'bin');
    const backupEnv={...process.env,APP_ENV:'development',BACKUP_TEST_ONLY:'true',DB_HOST:'127.0.0.1',DB_PORT:String(dbPort),DB_NAME:db,DB_USER:user,DB_PASSWORD:password,DB_TLS_CA:'',RESTORE_DB_NAME:restore,BACKUP_KEY_HEX:randomBytes(32).toString('hex'),MYSQL_BIN:path.join(exe,'mysql.exe'),MYSQLDUMP_BIN:path.join(exe,'mysqldump.exe')};
    for(const action of ['backup','verify','restore-test']){
      const run=spawnSync(process.execPath,[path.join(clean,'scripts/backup-release.cjs'),action,backup],{cwd:clean,env:backupEnv,encoding:'utf8',timeout:90000,windowsHide:true});
      assert.equal(run.status,0,action+' failed: '+(run.stderr||''));
    }
    for(const table of ['users','books','reading_sessions','clubs','user_avatars','migrations']){
      const [[source]]=await admin.query('SELECT COUNT(*) n FROM `'+db+'`.`'+table+'`');
      const [[target]]=await admin.query('SELECT COUNT(*) n FROM `'+restore+'`.`'+table+'`');
      assert.equal(target.n,source.n,table+' restored count');
    }
    const [[restoredAvatar]]=await admin.query('SELECT image FROM `'+restore+'`.user_avatars WHERE user_id=?',[a.user.id]);
    assert.deepEqual(restoredAvatar.image,image);
    console.log('PASS: encrypted dump authenticated and restored into fresh isolated schema; six table counts match.');
  }finally{await admin.end();}
  // HL-47/52: isolate the restored service, measure outage detection and prove a real API read.
  const {probe}=require('./hl47-probe.cjs');
  assert.equal((await probe(base)).ok,true);
  await kill(apiProcess);
  assert.equal((await probe(base,{timeout:1000})).ok,false);
  apiProcess=start(process.execPath,[path.join(clean,'dist/main.js')],{cwd:clean,env:{...apiEnv,DB_NAME:restore}},path.join(root,'restored-backend.log'));
  await retry(async()=>assert.equal((await probe(base)).ok,true),()=>check(apiProcess,'restored backend'));
  assert.equal((await authRequest('/auth/profile',200,'GET',undefined,A)).user.id,a.user.id);
  assert.equal((await authRequest(profile,200,'GET',undefined,A)).bio,'Leitor atualizado');
  await authRequest('/auth/profile',401,'GET',undefined,logged.access_token);
  console.log('HL52 local recovery time (backup + restore + restart + authenticated reads): '+(Date.now()-restoreStart)+' ms');
  // HL53: optional previous compiled commit, only against this disposable restored schema.
  if(process.env.HL_ROLLBACK_DIST){
    const previous=path.resolve(process.env.HL_ROLLBACK_DIST,'main.js');
    assert.ok(fs.existsSync(previous),'previous build missing');
    const started=Date.now();await kill(apiProcess);
    apiProcess=start(process.execPath,[previous],{cwd:path.dirname(path.dirname(previous)),env:{...apiEnv,DB_NAME:restore}},path.join(root,'rollback-backend.log'));
    await retry(async()=>assert.equal((await probe(base)).ok,true),()=>check(apiProcess,'rollback backend'));
    assert.equal((await authRequest('/auth/profile',200,'GET',undefined,A)).user.id,a.user.id);
    assert.equal((await authRequest(profile,200,'GET',undefined,A)).bio,'Leitor atualizado');
    await authRequest('/auth/profile',401,'GET',undefined,logged.access_token);
    console.log('HL53 previous artifact rollback accepted on restored schema: '+(Date.now()-started)+' ms');
  }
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
