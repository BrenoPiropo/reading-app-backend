const {DataSource}=require('typeorm');
// Read-only by default. Explicitly pass --apply after the technical retention policy is approved.
// Never delete user content, logs or backups here; those require a separate policy and restore ledger.
async function run(){
 require('dotenv').config();
 const e=process.env;
 if(!['development','staging','production'].includes(e.APP_ENV)||!e.DB_HOST||!e.DB_USER||!e.DB_PASSWORD||!e.DB_NAME)throw Error('Explicit database configuration required');
 if(e.APP_ENV!=='development'&&e.DB_NAME!=='readingapp_'+e.APP_ENV)throw Error('Database/stage mismatch');
 if(!['localhost','127.0.0.1','::1'].includes(e.DB_HOST)&&!e.DB_TLS_CA)throw Error('Configure DB_TLS_CA for remote database');
 const db=new DataSource({type:'mysql',host:e.DB_HOST,port:Number(e.DB_PORT||3306),username:e.DB_USER,password:e.DB_PASSWORD,database:e.DB_NAME,timezone:'Z',synchronize:false,...(e.DB_TLS_CA?{ssl:{ca:require('node:fs').readFileSync(e.DB_TLS_CA),rejectUnauthorized:true,verifyIdentity:true}}:{})});
 await db.initialize();
 try{
  const apply=process.argv.includes('--apply');
  if(apply&&process.env.RETENTION_AUTH_APPROVED!=='true')throw Error('Approval flag required');
  const rules=[
   ['account_tokens','expires_at<UTC_TIMESTAMP()'],
   ['auth_sessions','expires_at<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 30 DAY)']
  ];
  for(const [table,where] of rules){
   const [row]=await db.query('SELECT COUNT(*) n FROM '+table+' WHERE '+where);
   console.log(JSON.stringify({event:'auth_retention',table,eligible:Number(row.n),mode:apply?'apply':'dry-run'}));
   if(apply){const deleted=await db.query('DELETE FROM '+table+' WHERE '+where+' LIMIT 1000');console.log(JSON.stringify({table,deleted:deleted.affectedRows}));}
  }
 }finally{await db.destroy();}
}
run().catch(()=>{console.error('Retention operation failed; inspect environment and database availability.');process.exitCode=1;});
