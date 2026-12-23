const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),{performance}=require('node:perf_hooks');
const percentile=(times,p)=>times.slice().sort((a,b)=>a-b)[Math.max(0,Math.ceil(times.length*p)-1)];
const stats=times=>({n:times.length,p50Ms:+percentile(times,.5).toFixed(2),p95Ms:+percentile(times,.95).toFixed(2)});
async function runLoad({conn,base,sign,readingScope=false}){
 const [[db]]=await conn.query('SELECT DATABASE() db');assert.match(db.db,/^readingapp_fs06_[a-z0-9]+$/);
 assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/api$/);
 const users=[],tokens=[],books=[],clubs=[];
 for(let i=0;i<20;i++){
  const [u]=await conn.query("INSERT INTO users(name,email,password) VALUES(?,?,?)",['Synthetic load '+i,'load'+i+'@example.test','unusable-test-only']);
  const id=u.insertId,sid=randomUUID();users.push(id);
  await conn.query('INSERT INTO auth_sessions(id,user_id,auth_version,expires_at) VALUES(?,?,0,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 1 DAY))',[sid,id]);
  tokens.push(sign({sub:id,email:'load'+i+'@example.test',version:0,sid}));
  for(let j=0;j<25;j++){const [book]=await conn.query("INSERT INTO books(title,author,total_pages,current_page,status,users_Id) VALUES(?,?,200,20,'reading',?)",['Load book '+i+'-'+j,'Synthetic',id]);books.push(book.insertId);}
 }
 // Bulk fixture for representative small MVP.
 const sessions=books.flatMap(id=>Array.from({length:10},(_,j)=>[j+1,j+2,5,'2026-12-01',id]));
 for(let i=0;i<sessions.length;i+=500)await conn.query('INSERT INTO reading_sessions(start_page,end_page,duration_minutes,readAt,book_id) VALUES ?',[sessions.slice(i,i+500)]);
 if(readingScope){
  await conn.query('UPDATE users SET reading_ranking_enabled=1 WHERE id IN (?)',[users]);
  await conn.query('INSERT INTO ranking_daily(user_id,day,pages) VALUES ?',[users.map(id=>[id,'2026-12-01',275])]);
 }
 const insights=books.map(id=>[id,'Synthetic public post',1]);await conn.query('INSERT INTO insights(book_id,content,is_public) VALUES ?',[insights]);
 for(let i=0;i<40;i++){const id=randomUUID();clubs.push(id);await conn.query("INSERT INTO clubs(id,name,visibility) VALUES(?,?,'PUBLIC')",[id,'Load club '+i]);}
 const memberships=clubs.flatMap(id=>users.map((u,i)=>[randomUUID(),id,u,i===0?'LEADER':'MEMBER']));await conn.query('INSERT INTO club_members(id,club_id,user_id,role) VALUES ?',[memberships]);
 const pageIds=clubs.slice(0,25),baseline=[],optimized=[];
 for(let i=0;i<10;i++){
  let start=performance.now();const old=[];for(const id of pageIds){const [[r]]=await conn.query('SELECT COUNT(*) total FROM club_members WHERE club_id=?',[id]);old.push(Number(r.total));}baseline.push(performance.now()-start);
  start=performance.now();const [rows]=await conn.query('SELECT club_id,COUNT(*) total FROM club_members WHERE club_id IN (?) GROUP BY club_id',[pageIds]);optimized.push(performance.now()-start);const map=new Map(rows.map(r=>[r.club_id,Number(r.total)]));assert.deepEqual(pageIds.map(id=>map.get(id)),old);
 }
 const [explain]=await conn.query('EXPLAIN SELECT club_id,COUNT(*) total FROM club_members WHERE club_id IN (?) GROUP BY club_id',[pageIds]);
 const [before]=await conn.query("SHOW GLOBAL STATUS LIKE 'Innodb_row_lock_waits'");
 const routes={};
 for(const route of ['/books/page','/books/stats','/clubs/page',readingScope?'/gamification/reading-ranking':'/feed/page']){
  const times=[],statuses={};let failures=0;
  const routeStart=performance.now();
  await Promise.all(tokens.map(async token=>{for(let i=0;i<3;i++){const start=performance.now();try{const r=await fetch(base+route,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(10000)});await r.arrayBuffer();statuses[r.status]=(statuses[r.status]??0)+1;if(!r.ok)failures++;}catch{failures++;statuses.network=(statuses.network??0)+1;}times.push(performance.now()-start);}}));
  routes[route]={...stats(times),statuses,errorRate:failures/times.length,requestsPerSecond:+(times.length/((performance.now()-routeStart)/1000)).toFixed(2)};
 }
 const [after]=await conn.query("SHOW GLOBAL STATUS LIKE 'Innodb_row_lock_waits'");
 const report={fixture:{users:users.length,books:books.length,sessions:sessions.length,publicInsights:insights.length,clubs:clubs.length,memberships:memberships.length,concurrency:20,requestsPerRoute:60},clubMemberCountSql:{method:'Single connection serial SQL microbenchmark; earlier API dispatched individual counts concurrently.',before:{queries:25,...stats(baseline)},after:{queries:1,...stats(optimized)},explain:explain.map(r=>({type:r.type,key:r.key,rows:r.rows,extra:r.Extra}))},routes,rowLockWaitDelta:Number(after[0].Value)-Number(before[0].Value)};
 console.log('FS45_RESULT '+JSON.stringify(report));return report;
}
module.exports={runLoad};
