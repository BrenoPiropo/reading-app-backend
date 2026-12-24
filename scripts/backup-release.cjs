const fs=require('node:fs');
const fsp=require('node:fs/promises');
const path=require('node:path');
const crypto=require('node:crypto');
const {pipeline}=require('node:stream/promises');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const os=require('node:os');
const MAGIC=Buffer.from('RAPPBK01');
const IV_BYTES=12,TAG_BYTES=16;
function keyFrom(value){
 if(!/^[0-9a-f]{64}$/i.test(value||''))throw new Error('BACKUP_KEY_HEX must contain 32 random bytes encoded in hex');
 return Buffer.from(value,'hex');
}
function child(exe,args,env,input='ignore'){
 const p=spawn(exe,args,{env,windowsHide:true,stdio:[input,'pipe','inherit']});
 const done=once(p,'close').then(([code])=>{if(code!==0)throw new Error('MySQL tool failed: '+code);});
 done.catch(()=>{});return {p,done};
}
async function encryptStream(input,output,key){
 const iv=crypto.randomBytes(IV_BYTES);
 const cipher=crypto.createCipheriv('aes-256-gcm',key,iv);
 cipher.setAAD(MAGIC);
 const fd=await fsp.open(output,'wx',0o600);
 try{
  await fd.write(Buffer.concat([MAGIC,iv]));
 }finally{await fd.close();}
 await pipeline(input,cipher,fs.createWriteStream(output,{flags:'a'}));
 await fsp.appendFile(output,cipher.getAuthTag());
 const final=await fsp.open(output,'r+');try{await final.sync();}finally{await final.close();}
}
async function decryptFile(input,output,key){
 const fd=await fsp.open(input,'r');
 try{
  const {size}=await fd.stat();
  const offset=MAGIC.length+IV_BYTES;
  if(size<=offset+TAG_BYTES)throw new Error('Invalid backup');
  const head=Buffer.alloc(offset),tag=Buffer.alloc(TAG_BYTES);
  await fd.read(head,0,offset,0);await fd.read(tag,0,TAG_BYTES,size-TAG_BYTES);
  if(!head.subarray(0,MAGIC.length).equals(MAGIC))throw new Error('Invalid backup header');
  const decipher=crypto.createDecipheriv('aes-256-gcm',key,head.subarray(MAGIC.length));
  decipher.setAAD(MAGIC);decipher.setAuthTag(tag);
  await pipeline(fs.createReadStream(input,{start:offset,end:size-TAG_BYTES-1}),decipher,fs.createWriteStream(output,{flags:'wx',mode:0o600}));
 }finally{await fd.close();}
}
function connection(env){
 for(const k of ['DB_HOST','DB_PORT','DB_USER','DB_PASSWORD'])if(!env[k])throw new Error('Missing '+k);
 if(!/^[0-9]+$/.test(env.DB_PORT)||Number(env.DB_PORT)>65535||Number(env.DB_PORT)<1)throw new Error('Invalid DB_PORT');
 const remote=!['localhost','127.0.0.1','::1'].includes(env.DB_HOST);
 if(remote&&!env.DB_TLS_CA)throw new Error('DB_TLS_CA required for remote backup');
 const tls=env.DB_TLS_CA?['--ssl-mode=VERIFY_IDENTITY','--ssl-ca='+env.DB_TLS_CA]:[];
 return {args:['--host='+env.DB_HOST,'--port='+env.DB_PORT,'--user='+env.DB_USER,'--protocol=TCP',...tls],env:{...env,MYSQL_PWD:env.DB_PASSWORD}};
}
async function query(sql,db,c,exe){
 const {p,done}=child(exe,[...c.args,'--batch','--skip-column-names',db,'--execute='+sql],c.env);
 let result='';for await(const chunk of p.stdout)result+=chunk;
 await done;return result.trim();
}
async function main(argv,env){
 const [action,file]=argv;
 if(!file||!['backup','verify','restore-test'].includes(action))throw new Error('Usage: backup-release.cjs backup|verify|restore-test encrypted-file');
 const key=keyFrom(env.BACKUP_KEY_HEX);
 if(action==='backup'){
  const synthetic=env.APP_ENV==='development' && env.BACKUP_TEST_ONLY==='true' && env.DB_HOST==='127.0.0.1' && /^readingapp_(fs06|fsrank)_[a-f0-9]+$/.test(env.DB_NAME||'');
  if(!synthetic && (!['staging','production','development'].includes(env.APP_ENV)||env.DB_NAME!=='readingapp_'+env.APP_ENV))throw new Error('Explicit APP_ENV/DB_NAME pair required');
  const c=connection(env), temp=file+'.'+crypto.randomUUID()+'.partial';
  const {p,done}=child(env.MYSQLDUMP_BIN||'mysqldump',[...c.args,'--single-transaction','--quick','--no-tablespaces','--set-gtid-purged=OFF','--skip-add-drop-table',env.DB_NAME],c.env);
  try{
   await Promise.all([encryptStream(p.stdout,temp,key),done]);
   // Reserve a unique name and promote only the fully authenticated file.
   const lock=file+'.lock';const fd=await fsp.open(lock,'wx',0o600);
   try{
    try{await fsp.access(file);throw new Error('Backup already exists');}catch(e){if(e.code!=='ENOENT')throw e;}
    await fsp.rename(temp,file);
   }finally{await fd.close();await fsp.rm(lock,{force:true});}
   console.log('Encrypted backup saved');
  }finally{if(p.exitCode===null)p.kill();await fsp.rm(temp,{force:true});}
  return;
 }
 const dir=await fsp.mkdtemp(path.join(os.tmpdir(),'readingapp-restore-'));
 const plain=path.join(dir,'verified.sql');
 try{
  await decryptFile(file,plain,key);
  if(action==='verify'){console.log('Backup authentication verified');return;}
  const db=env.RESTORE_DB_NAME;
  if(!db||!/^readingapp_restore_[a-z0-9_]+$/.test(db)||!['localhost','127.0.0.1'].includes(env.DB_HOST)||env.DB_NAME===db||env.APP_ENV!=='development')throw new Error('Restore restricted to distinct local disposable database and development');
  const c=connection(env),exe=env.MYSQL_BIN||'mysql';
  const count=await query('SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()',db,c,exe);
  if(count!=='0')throw new Error('Restore database must be empty');
  const {p,done}=child(exe,[...c.args,'--one-database',db],c.env,'pipe');p.stdout.resume();
  await Promise.all([pipeline(fs.createReadStream(plain),p.stdin),done]);
  for(const table of ['users','books','reading_sessions']){
   const exists=await query("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='"+table+"'",db,c,exe);
   if(exists!=='1')throw new Error('Required table missing: '+table);
  }
  console.log('Isolated restore completed; run domain checks and deletion replay before releasing.');
 }finally{await fsp.rm(plain,{force:true});await fsp.rmdir(dir);}
}
module.exports={keyFrom,encryptStream,decryptFile,connection};
if(require.main===module)main(process.argv.slice(2),process.env).catch(e=>{console.error(e.message);process.exitCode=1;});


