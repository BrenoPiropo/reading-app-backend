const assert=require('node:assert/strict'),{randomBytes,createHash}=require('node:crypto');
async function verifyAccountSessions(request,conn){
 const [[db]]=await conn.query('SELECT DATABASE() db');assert.match(db.db,/^readingapp_fs06_[a-z0-9]+$/);
 const password='StrongPass123!',email='account@example.test';
 const a=await request('/auth/register',201,'POST',{name:'Account Tester',email,password});
 const b=await request('/auth/login',200,'POST',{email,password});
 const other=await request('/auth/register',201,'POST',{name:'Other Tester',email:'other@example.test',password});
 assert.match(a.refresh_token,/^[a-f0-9]{64}$/);assert.notEqual(a.refresh_token,b.refresh_token);
 const renewed=await request('/auth/refresh',200,'POST',{token:a.refresh_token});
 assert.notEqual(renewed.refresh_token,a.refresh_token);
 await request('/auth/profile',200,'GET',undefined,renewed.access_token);
 await request('/auth/refresh',401,'POST',{token:a.refresh_token});
 await request('/auth/profile',401,'GET',undefined,renewed.access_token);
 await request('/auth/profile',200,'GET',undefined,b.access_token);
 console.log('FS38 rotation, replay revocation, separate device passed');
 const club=await request('/clubs',201,'POST',{name:'Synthetic club',genre:'Fiction',description:'Synthetic test for leadership',readingPeriod:'MONTHLY',visibility:'PUBLIC'},b.access_token);
 await request('/clubs/'+club.id+'/join',201,'POST',undefined,other.access_token);
 const full=await request('/clubs/'+club.id,200,'GET',undefined,b.access_token);
 const target=full.members.find(m=>m.userId===other.user.id);
 await request('/clubs/'+club.id+'/leadership/'+target.id,403,'POST',undefined,other.access_token);
 await request('/clubs/'+club.id+'/leadership/'+target.id,201,'POST',undefined,b.access_token);
 const updated=await request('/clubs/'+club.id,200,'GET',undefined,other.access_token);
 assert.deepEqual(updated.members.filter(m=>m.role==='LEADER').map(m=>m.userId),[other.user.id]);
 console.log('FS41 transfer authorization and unique leadership passed');
 const create=async(purpose,expired=false)=>{
  const token=randomBytes(32).toString('hex'),hash=createHash('sha256').update(token).digest('hex');
  await conn.query('INSERT INTO account_tokens(hash,user_id,purpose,email,auth_version,expires_at) VALUES(?,?,?,?,0,DATE_ADD(UTC_TIMESTAMP(),INTERVAL ? MINUTE))',[hash,a.user.id,purpose,email,expired?-1:1]);return token;
 };
 const expired=await create('verify',true);await request('/auth/verify-email',401,'POST',{token:expired});
 const verify=await create('verify');await request('/auth/verify-email',204,'POST',{token:verify});await request('/auth/verify-email',401,'POST',{token:verify});
 assert.equal((await request('/auth/profile',200,'GET',undefined,b.access_token)).user.emailVerified,true);
 const reset=await create('reset');await request('/auth/reset-password',204,'POST',{token:reset,password:'NewPassword456!'});
 await request('/auth/profile',401,'GET',undefined,b.access_token);
 await request('/auth/reset-password',401,'POST',{token:reset,password:'NewPassword789!'});
 await request('/auth/login',401,'POST',{email,password});
 await request('/auth/login',200,'POST',{email,password:'NewPassword456!'});
 console.log('FS37 expiration, single-use, email verification and password reset revocation passed');
}
module.exports={verifyAccountSessions};

