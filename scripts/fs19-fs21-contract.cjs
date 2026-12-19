const assert=require('node:assert/strict');
async function verifyHistoryOrder(request,{bookA,tokenA},conn){
  const get=route=>request(route,200,'GET',undefined,tokenA);
  const post=(route,body)=>request(route,201,'POST',body,tokenA);
  const session=(readAt,startPage,endPage)=>post('/sessions',{bookId:bookA.id,readAt,startPage,endPage});
  const a=await session('2026-12-18',10,15),b=await session('2026-12-17',1,5),c=await session('2026-12-18',20,25);
  const note=(fields)=>post('/insights',{bookId:bookA.id,...fields});
  const n1=await note({content:'Linked first',sessionId:a.id,page:12});
  const n2=await note({content:'Independent',page:12});
  const n3=await note({content:'Linked second',sessionId:b.id,page:2});
  await conn.query('UPDATE insights SET created_at=? WHERE id IN (?,?)',['2026-12-18 12:00:00',n1.id,n2.id]);
  await conn.query('UPDATE insights SET created_at=? WHERE id=?',['2026-12-17 12:00:00',n3.id]);
  const ids=rows=>rows.map(r=>r.id);
  const detail=await get('/books/'+bookA.id);
  assert.deepEqual(ids(detail.sessions),[c.id,a.id,b.id]);
  assert.deepEqual(ids(detail.insights),[n2.id,n1.id,n3.id]);
  assert.deepEqual(ids(await get('/sessions/book/'+bookA.id)),[c.id,a.id,b.id]);
  const notes=await get('/insights/book/'+bookA.id);
  assert.deepEqual(ids(notes),[n2.id,n1.id,n3.id]);
  assert.deepEqual(notes.map(n=>n.sessionId),[null,a.id,b.id]);
  await request('/sessions/'+a.id,200,'DELETE',undefined,tokenA);
  assert.equal((await get('/insights/book/'+bookA.id)).find(n=>n.id===n1.id).sessionId,null);
  console.log('FS-20: chronological dates and ID tie-breaks, all read endpoints, explicit links and SET NULL verified.');
}
module.exports={verifyHistoryOrder};
