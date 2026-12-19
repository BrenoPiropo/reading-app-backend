const assert=require('node:assert/strict');
async function verifyFs22To26(request,{bookA,tokenA,tokenB,userA,userB,suffix},conn){
 const get=(p,t=tokenA,status=200)=>request(p,status,'GET',undefined,t);
 const post=(p,b,t=tokenA,key,status=201)=>request(p,status,'POST',b,t,key?{'Idempotency-Key':key}:{});
 const walk=async(path,t=tokenA,limit=7)=>{const items=[];let cursor=null,calls=0;do{const page=await get(path+'?limit='+limit+(cursor?'&cursor='+encodeURIComponent(cursor):''),t);items.push(...page.items);cursor=page.nextCursor;assert.ok(++calls<100);}while(cursor);assert.equal(new Set(items.map(x=>x.id)).size,items.length);return items;};
 const ids=rows=>rows.map(x=>x.id);
 const session=await post('/sessions',{bookId:bookA.id,startPage:1,endPage:5,readAt:'2026-12-19'},tokenA,'session-offline');
 assert.equal((await post('/sessions',{bookId:bookA.id,startPage:1,endPage:5,readAt:'2026-12-19'},tokenA,'session-offline')).id,session.id);
 const input={bookId:bookA.id,content:'Offline private note',page:3,sessionId:session.id};
 const [n1,n2]=await Promise.all([post('/insights',input,tokenA,'note-offline'),post('/insights',input,tokenA,'note-offline')]);
 assert.equal(n1.id,n2.id);await post('/insights',{...input,content:'Different'},tokenA,'note-offline',409);
 await post('/insights',input,tokenB,'note-offline',404);
 // Synthetic large lists. Deliberately identical timestamps and civil dates.
 await conn.query('INSERT INTO reading_sessions(book_id,start_page,end_page,readAt) VALUES ?',[Array.from({length:40},()=>[bookA.id,1,5,'2026-12-18'])]);
 await conn.query('INSERT INTO insights(book_id,page,content,is_public,created_at) VALUES ?',[Array.from({length:40},(_,i)=>[bookA.id,i+1,'Seed note '+i,0,'2026-12-18 12:00:00.123456'])]);
 const all=await get('/books/'+bookA.id),start=Date.now();
 const sessions=await walk('/sessions/book/'+bookA.id+'/page'),notes=await walk('/insights/book/'+bookA.id+'/page');
 assert.deepEqual(ids(sessions),ids(all.sessions));assert.deepEqual(ids(notes),ids(all.insights));
 const summary=await get('/books/'+bookA.id+'/summary');assert.equal(summary.sessions,undefined);assert.equal(summary.insightCount,all.insights.length);assert.deepEqual(summary.readingMetrics,all.readingMetrics);
 const filter=await get('/sessions/book/'+bookA.id+'/page?date=2026-12-19&page=3');assert.deepEqual(ids(filter.items),[session.id]);
 const linked=await get('/insights/book/'+bookA.id+'/page?session='+session.id+'&date=2026-12-19');assert.equal(linked.items[0].session.id,session.id);
 const byPage=await get('/insights/book/'+bookA.id+'/page?order=page&limit=2');assert.ok(byPage.nextCursor);assert.ok(byPage.items[0].page<=byPage.items[1].page);
 const later=await get('/insights/book/'+bookA.id+'/page?order=page&limit=2&cursor='+encodeURIComponent(byPage.nextCursor));assert.ok(!later.items.some(x=>byPage.items.some(y=>y.id===x.id)));
 const page=await get('/books/page?limit=1');assert.equal(page.items[0].sessions,undefined);
 assert.deepEqual(page.items[0].readingMetrics,all.readingMetrics);
 console.log('History pages latency ms:',Date.now()-start,'legacy bytes:',Buffer.byteLength(JSON.stringify(all)),'shelf page bytes:',Buffer.byteLength(JSON.stringify(page)));
 await get('/sessions/book/'+bookA.id+'/page?limit=1',tokenB,404);await get('/books/page?cursor=bad',tokenA,400);await get('/books/page?limit=101',tokenA,400);
 await request('/insights/'+n1.id+'/visibility',200,'PATCH',{isPublic:true},tokenA);
 assert.ok((await walk('/feed/page',tokenB,10)).some(p=>p.id==='insight-'+n1.id));assert.ok(!(await walk('/feed/page',tokenB,10)).some(p=>p.content==='Seed note 0'));
 const club=await post('/clubs',{name:'Concurrent '+suffix,genre:'Literature',description:'Disposable test club',readingPeriod:'MONTHLY',visibility:'PUBLIC'});
 const base='/clubs/'+club.id;await post(base+'/join',{},tokenB);
 const book=await post(base+'/books',{title:'First',author:'Author',totalPages:100},tokenA,'club-first');
 const goal=await post(base+'/goals',{description:'Read chapter',type:'pages',amount:10,startDate:'2026-12-19',endDate:'2026-12-31'});
 await Promise.all([post(base+'/goals/'+goal.id+'/complete',{},tokenA),post(base+'/goals/'+goal.id+'/complete',{},tokenB)]);
 await post(base+'/goals/'+goal.id+'/complete',{},tokenA);
 assert.deepEqual(new Set((await get(base+'/goals/'+goal.id+'/completed')).completedUserIds),new Set([userA,userB]));
 const [[count]]=await conn.query('SELECT COUNT(*) n FROM club_goal_completions WHERE goal_id=?',[goal.id]);assert.equal(Number(count.n),2);
 await conn.query("CREATE TRIGGER fs25_fail_notification BEFORE INSERT ON notification_jobs FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Synthetic outbox failure'");
 try {await post(base+'/books',{title:'Second',author:'Author',totalPages:100},tokenA,'club-second',500);}
 finally{await conn.query('DROP TRIGGER fs25_fail_notification');}
 const [[before]]=await conn.query('SELECT COUNT(*) n FROM club_books WHERE club_id=?',[club.id]);assert.equal(Number(before.n),1);
 const switched=await post(base+'/books',{title:'Second',author:'Author',totalPages:100},tokenA,'club-second');
 const retry=await post(base+'/books',{title:'Second',author:'Author',totalPages:100},tokenA,'club-second');assert.equal(switched.id,retry.id);
 const [[books]]=await conn.query('SELECT COUNT(*) n FROM club_books WHERE club_id=?',[club.id]);assert.equal(Number(books.n),2);
 const [[jobs]]=await conn.query("SELECT COUNT(*) n,COUNT(DISTINCT dedup_key) uniqueN FROM notification_jobs WHERE JSON_UNQUOTE(JSON_EXTRACT(payload,'$.clubId'))=?",[club.id]);assert.equal(Number(jobs.n),Number(jobs.uniqueN));
 await conn.query('INSERT INTO club_messages(id,club_id,user_id,content,created_at) VALUES ?',[Array.from({length:205},(_,i)=>[require('node:crypto').randomUUID(),club.id,userA,'Message '+i,'2026-12-18 12:00:00.123456'])]);
 const messages=await walk(base+'/messages/page',tokenB,50);assert.equal(messages.length,205);
 assert.ok((await walk('/clubs/mine/page',tokenB,20)).some(c=>c.id===club.id));
 console.log('FS-23/25/26: cursors, private feed, concurrent completions, retry-safe switch and offline creation verified.');
}
module.exports={verifyFs22To26};
