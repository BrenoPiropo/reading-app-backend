// Restricted operator CLI. Credentials are injected by the operator, never passed in argv.
const mysql=require('mysql2/promise');
const [action='list',id,decision,confirmation]=process.argv.slice(2);
async function run(){
 const e=process.env;
 if(!['development','staging','production'].includes(e.APP_ENV)||!e.DB_HOST||!e.DB_NAME||!e.DB_USER||!e.DB_PASSWORD||!e.DB_PORT)throw Error('Explicit database configuration required.');
 if(e.APP_ENV!=='development'&&e.DB_NAME!=='readingapp_'+e.APP_ENV)throw Error('Database/stage mismatch.');
 if(!['localhost','127.0.0.1','::1'].includes(e.DB_HOST)&&!e.DB_TLS_CA)throw Error('Configure DB_TLS_CA for remote database');
 const db=await mysql.createConnection({host:e.DB_HOST,port:Number(e.DB_PORT),database:e.DB_NAME,user:e.DB_USER,password:e.DB_PASSWORD, ...(e.DB_TLS_CA?{ssl:{ca:require('node:fs').readFileSync(e.DB_TLS_CA),rejectUnauthorized:true,verifyIdentity:true}}:{})});
 try{
  if(action==='list'){const [rows]=await db.execute("SELECT id,reporter_id,target_id,message_id,reason,details,created_at FROM reader_reports WHERE status='open' ORDER BY created_at LIMIT 100");console.log(JSON.stringify(rows,null,2));return;}
  if(action!=='resolve'||!/^[a-f0-9-]{36}$/i.test(id??'')||!['dismiss','hide-message','suspend-reader'].includes(decision)||confirmation!=='--apply')throw Error('Usage: list | resolve <uuid> dismiss|hide-message|suspend-reader --apply');
  await db.beginTransaction();
  const [[report]]=await db.execute("SELECT target_id,message_id FROM reader_reports WHERE id=? AND status='open' FOR UPDATE",[id]);
  if(!report)throw Error('Open report not found.');
  if(decision==='hide-message'){if(!report.message_id)throw Error('No message linked.');await db.execute('UPDATE club_messages SET moderation_hidden=1 WHERE id=? AND user_id=?',[report.message_id,report.target_id]);}
  if(decision==='suspend-reader'){if(!report.target_id)throw Error('Reader deleted.');await db.execute('UPDATE users SET social_suspended=1,reading_ranking_enabled=0,reading_profile_public=0 WHERE id=?',[report.target_id]);}
  await db.execute('UPDATE reader_reports SET status=?,resolved_at=UTC_TIMESTAMP() WHERE id=?',[decision==='dismiss'?'dismissed':'resolved',id]);
  await db.commit();console.log('Decision recorded.');
 }catch(e){await db.rollback();throw e;}finally{await db.end();}
}
run().catch(e=>{console.error(e.message);process.exitCode=1;});
