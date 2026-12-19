const assert=require('node:assert/strict');

async function verifyContentLifecycle(request,{bookA,bookB,tokenA,tokenB},conn){
  const book=()=>request('/books/'+bookA.id,200,'GET',undefined,tokenA);
  const notes=()=>request('/insights/book/'+bookA.id,200,'GET',undefined,tokenA);
  const review=()=>request('/reviews/book/'+bookA.id,200,'GET',undefined,tokenA);
  const note=(fields,status=201,token=tokenA)=>request('/insights',status,'POST',{bookId:bookA.id,...fields},token);
  const rate=(fields,status=201,token=tokenA)=>request('/reviews',status,'POST',{bookId:bookA.id,rating:4,...fields},token);
  const patchNote=(id,fields,status=200,token=tokenA)=>request('/insights/'+id,status,'PATCH',fields,token);
  const patchReview=(id,fields,status=200,token=tokenA)=>request('/reviews/'+id,status,'PATCH',fields,token);
  const session=await request('/sessions',201,'POST',{bookId:bookA.id,startPage:1,endPage:10,readAt:'2026-12-19'},tokenA);
  for(const fields of [{},{content:''},{content:'   '},{content:'ab'},{content:'x'.repeat(10001)},{content:'Valid note',page:-1},{content:'Valid note',page:0},{content:'Valid note',page:121},{content:'Valid note',page:1.5},{content:'Valid note',page:1,pageNumber:2},{content:'Valid note',quote:'Different note'}])await note(fields,400);
  for(const fields of [{},{content:'  '},{content:'short'},{content:'x'.repeat(10001)},{content:'Valid review text',rating:6}])await rate(fields,400);
  assert.deepEqual(await notes(),[]);
  const linked=await note({quote:'  Important linked note  ',pageNumber:100,sessionId:session.id});
  assert.equal(linked.content,'Important linked note');assert.equal(linked.page,100);
  const independent=await note({content:'Independent note'});
  assert.equal(independent.sessionId,null);assert.equal(independent.page,null);
  const other=await request('/insights',201,'POST',{bookId:bookB.id,content:'Another account note'},tokenB);
  await note({content:'Forbidden note'},404,tokenB);
  await patchNote(linked.id,{content:'Forbidden note'},404,tokenB);
  const originalLinked=(await notes()).find(n=>n.id===linked.id);
  for(const fields of [{content:null},{content:''},{page:121},{page:-1},{page:1,pageNumber:2},{sessionId:null},{bookId:bookB.id}])await patchNote(linked.id,fields,400);
  assert.deepEqual((await notes()).find(n=>n.id===linked.id),originalLinked);
  await request('/books/'+bookA.id,400,'PATCH',{totalPages:99},tokenA);
  assert.equal((await book()).totalPages,120);
  const edited=await patchNote(independent.id,{content:'  Edited standalone note  ',page:20});
  assert.equal(edited.id,independent.id);assert.equal(edited.content,'Edited standalone note');assert.equal(edited.page,20);
  assert.equal((await patchNote(independent.id,{page:null})).page,null);
  await request('/insights/'+independent.id,200,'DELETE',undefined,tokenA);
  assert.equal((await notes()).length,1);
  // Two simultaneous complete POSTs upsert one stable review.
  const [a,b]=await Promise.all([rate({content:'First valid review text'}),rate({content:'Second valid review text',rating:5})]);
  assert.equal(a.id,b.id);
  const before=await review();
  assert.equal(before.createdAt,a.createdAt);
  await patchReview(before.id,{rating:null},400);
  await patchReview(before.id,{content:null},400);
  await patchReview(before.id,{content:'short'},400);
  assert.deepEqual(await review(),before);
  await request('/reviews/'+before.id+'/visibility',200,'PATCH',{isPublic:true},tokenA);
  const r=await patchReview(before.id,{rating:3});
  assert.equal(r.id,before.id);assert.equal(r.createdAt,before.createdAt);assert.equal(r.content,before.content);assert.equal(r.isPublic,false);
  const upsert=await rate({rating:4,content:'  Complete review update  '});
  assert.equal(upsert.id,before.id);assert.equal(upsert.content,'Complete review update');assert.equal(upsert.createdAt,before.createdAt);
  await patchReview(before.id,{content:'Foreign review edit'},404,tokenB);
  // FS-11 preserves linked notes on session deletion, including metadata/consent.
  await request('/insights/'+linked.id+'/visibility',200,'PATCH',{isPublic:true},tokenA);
  const preserved=(await notes())[0];
  await request('/sessions/'+session.id,200,'DELETE',undefined,tokenA);
  const after=(await notes())[0];
  assert.deepEqual(after,{...preserved,sessionId:null});
  assert.equal((await book()).currentPage,0);
  assert.equal((await patchNote(linked.id,{content:'Edited after unlink'})).sessionId,null);
  const second=await request('/sessions',201,'POST',{bookId:bookA.id,startPage:1,endPage:5,readAt:'2026-12-19'},tokenA);
  await note({content:'Linked when book deleted',sessionId:second.id});
  // Intentional entire-book deletion cascades via book_id, even for linked notes.
  await request('/books/'+bookA.id,200,'DELETE',undefined,tokenA);
  const [[counts]]=await conn.query('SELECT (SELECT COUNT(*) FROM insights WHERE book_id=?) notes,(SELECT COUNT(*) FROM reading_sessions WHERE book_id=?) sessions,(SELECT COUNT(*) FROM reviews WHERE book_id=?) reviews',[bookA.id,bookA.id,bookA.id]);
  assert.deepEqual([Number(counts.notes),Number(counts.sessions),Number(counts.reviews)],[0,0,0]);
  const others=await request('/insights/book/'+bookB.id,200,'GET',undefined,tokenB);
  assert.ok(others.some(n=>n.id===other.id));
  console.log('FS-10/11: validation, aliases, one-note editing/deletion, concurrent review upsert, partial edit, ownership, SET NULL preservation and book cascade verified.');
}
module.exports={verifyContentLifecycle};
