const {DataSource}=require('typeorm');
// Read-only by default. Explicitly pass --apply after the technical retention policy is approved.
// Never delete user content, logs or backups here; those require a separate policy and restore ledger.
async function run(){
 require('dotenv').config();
 const db=new DataSource({type:'mysql',host:process.env.DB_HOST,port:Number(process.env.DB_PORT||3306),username:process.env.DB_USER,password:process.env.DB_PASSWORD,database:process.env.DB_NAME,timezone:'Z',synchronize:false});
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
