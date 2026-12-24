const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),{spawnSync}=require('child_process');
const {DataSource}=require('typeorm');
async function verifyMigrationBackup({host,port,user,password,database,restoreDB,binDir,output}){
 if(host!=='127.0.0.1'||!/^readingapp_fs[a-z0-9_]+$/.test(database)||!/^readingapp_fs[a-z0-9_]+$/.test(restoreDB)||database===restoreDB)throw Error('Disposable databases only');
 const ds=new DataSource({type:'mysql',host,port,username:user,password,database,timezone:'Z',entities:[path.join(__dirname,'../dist/**/*.entity.js')],migrations:[path.join(__dirname,'../dist/database/migrations/*.js')],synchronize:false});
 await ds.initialize();
 try{
 const count=async()=>Number((await ds.query('SELECT COUNT(*) n FROM migrations'))[0].n);
 const latest=ds.migrations.length;
 assert.equal(await count(),latest);
 const before=Number((await ds.query('SELECT COUNT(*) n FROM club_goal_completions'))[0].n);
 assert.ok(before>0,'requires synthetic goal completion fixture');
 await ds.undoLastMigration();assert.equal(await count(),latest-1);
 await ds.runMigrations();assert.equal(await count(),latest);
 assert.equal(Number((await ds.query('SELECT COUNT(*) n FROM club_goal_completions'))[0].n),before);
 console.log(`FS-28: migrations ${latest-1}/${latest} rollback and upgrade (synthetic database only) validated.`);
 await ds.query('CREATE DATABASE '+restoreDB);
 const args=['--host='+host,'--port='+port,'--user='+user];
 const env={...process.env,MYSQL_PWD:password};
 const dump=spawnSync(path.join(binDir,process.platform==='win32'?'mysqldump.exe':'mysqldump'),[...args,'--single-transaction','--no-tablespaces','--set-gtid-purged=OFF',database],{env,encoding:'buffer',maxBuffer:16*1024*1024,windowsHide:true});
 assert.equal(dump.status,0,'mysqldump failed');assert.ok(dump.stdout.length>0);fs.writeFileSync(output,dump.stdout);
 const restore=spawnSync(path.join(binDir,process.platform==='win32'?'mysql.exe':'mysql'),[...args,restoreDB],{env,input:dump.stdout,encoding:'utf8',maxBuffer:1024*1024,windowsHide:true});
 assert.equal(restore.status,0,'restore failed');
 for(const table of ['users','books','reading_sessions','insights','club_goals','club_goal_completions','notification_jobs','migrations']){
   const [a]=await ds.query('SELECT COUNT(*) n FROM '+database+'.'+table),[b]=await ds.query('SELECT COUNT(*) n FROM '+restoreDB+'.'+table);assert.equal(Number(a.n),Number(b.n),table);
 }
 await assert.rejects(ds.query('INSERT INTO '+restoreDB+'.club_goal_completions(goal_id,member_id) VALUES (?,?)',['missing','missing']));
 console.log('FS-28: SQL backup restored to separate disposable schema, 8 counts and foreign key checked; bytes:',dump.stdout.length);
 }finally{await ds.destroy();}
}
module.exports={verifyMigrationBackup};
if(require.main===module){
 if(process.env.FS28_DISPOSABLE_CONFIRM!=='YES')throw Error('Set FS28_DISPOSABLE_CONFIRM=YES only for a synthetic database');
 const database=process.env.DB_NAME;
 verifyMigrationBackup({host:process.env.DB_HOST,port:Number(process.env.DB_PORT),user:process.env.DB_USER,password:process.env.DB_PASSWORD,database,restoreDB:database+'_restore',binDir:process.env.MYSQL_BIN_DIR||'',output:process.env.FS28_DUMP_FILE||'synthetic-backup.sql'}).catch(e=>{console.error(e.message);process.exitCode=1;});
}
