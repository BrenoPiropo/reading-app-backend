const assert = require('node:assert/strict');

async function verifyReadingRules(request, { bookA, tokenA }) {
  const post = (payload, status=201) => request('/sessions',status,'POST',{bookId:bookA.id,startPage:1,endPage:1,readAt:'2026-12-19',durationMinutes:0,...payload},tokenA);
  const detail = () => request('/books/'+bookA.id,200,'GET',undefined,tokenA);
  const initial = await detail();
  for(const payload of [
    {startPage:0},{endPage:0},{startPage:2,endPage:1},{endPage:121},{startPage:1.5},
    {startPage:'1x'},{durationMinutes:-1},{durationMinutes:1.5},{readAt:'2026-02-30'},
    {readAt:'2026-12-19T01:00:00Z'},{readAt:null},
  ]) await post(payload,400);
  assert.deepEqual(await detail(),initial);
  await request('/books',400,'POST',{title:'Invalid',author:'Test',totalPages:10,currentPage:11},tokenA);
  await request('/books',400,'POST',{title:'Invalid',author:'Test',totalPages:0},tokenA);
  await request('/books/external',400,'POST',{externalId:'bad',title:'Invalid',author:'Test',totalPages:0},tokenA);
  await request('/books/'+bookA.id,400,'PATCH',{totalPages:0},tokenA);
  const a=await post({readAt:'2024-02-29'});
  assert.equal(a.readAt,'2024-02-29');
  await post({startPage:5,endPage:10});
  await post({startPage:8,endPage:12});
  await post({startPage:40,endPage:40});
  await post({startPage:5,endPage:10});
  const book=await detail();
  assert.deepEqual(book.readingMetrics,{position:40,pagesRead:19,uniquePagesRead:10,unreadPages:110});
  const shelf=await request('/books',200,'GET',undefined,tokenA);
  assert.deepEqual(shelf.find(b=>b.id===bookA.id).readingMetrics,book.readingMetrics);
  for(const patch of [{startPage:0},{endPage:null},{durationMinutes:-1},{readAt:'2025-02-29'},{readAt:null}])
    await request('/sessions/'+a.id,400,'PATCH',patch,tokenA);
  assert.deepEqual(await detail(),book);
  const profile=await request('/gamification/profile',200,'GET',undefined,tokenA);
  assert.equal(profile.stats.totalPagesRead,19);
  assert.equal(profile.stats.uniquePagesRead,10);
  assert.equal(profile.stats.totalPosition,40);
  console.log('FS-07: invalid dates/pages/duration, leap day, one page, overlaps, gaps, rereads and metrics across API verified.');
}
module.exports={verifyReadingRules};
