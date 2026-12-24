const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');

async function verifyReadingGoals(request){
  const endpoint='/users/me/reading-goals';
  await request(endpoint,401);
  const register=async name=>(await request('/auth/register',201,'POST',{name,email:randomUUID()+'@example.test',password:'QaTestReading2026!'})).access_token;
  const a=await register('Reader Alpha'),b=await register('Reader Beta');
  const {today}=await request(endpoint,200,'GET',undefined,a);
  const settings={daily:20,weekly:140,monthly:600};
  await request(endpoint,400,'PATCH',{...settings,daily:0},a);
  await request(endpoint,400,'PATCH',{...settings,userId:2},a);
  const saved=await request(endpoint,200,'PATCH',settings,a);
  assert.deepEqual(saved.goals.map(g=>g.target),[20,140,600]);
  const book=async(token,title)=>request('/books',201,'POST',{title,author:'QA Author',totalPages:120},token);
  const a1=await book(a,'First book'),a2=await book(a,'Second book'),b1=await book(b,'Private other book');
  const session=async(token,bookId,endPage)=>request('/sessions',201,'POST',{bookId,startPage:1,endPage,readAt:today},token);
  const s1=await session(a,a1.id,15),s2=await session(a,a2.id,10);await session(b,b1.id,50);
  const progress=async token=>(await request(endpoint,200,'GET',undefined,token)).goals;
  assert.deepEqual((await progress(a)).map(g=>g.pagesRead),[25,25,25]);
  assert.equal((await progress(a))[0].completed,true);
  assert.equal((await progress(b))[0].pagesRead,50);
  await request('/sessions/'+s1.id,200,'PATCH',{endPage:5},a);
  assert.deepEqual((await progress(a)).map(g=>g.pagesRead),[15,15,15]);
  await request('/sessions/'+s2.id,200,'DELETE',undefined,a);
  assert.deepEqual((await progress(a)).map(g=>g.pagesRead),[5,5,5]);
  await request('/books/'+a1.id,200,'DELETE',undefined,a);
  assert.deepEqual((await progress(a)).map(g=>g.pagesRead),[0,0,0]);
  assert.equal((await progress(b))[0].pagesRead,50);
  assert.deepEqual((await request(endpoint,200,'PATCH',{daily:20,weekly:null,monthly:null},a)).goals.map(g=>g.target),[20,null,null]);
  console.log('Reading goals: goals, multi-book aggregation, owner isolation and edit/delete recalculation passed.');
}
module.exports={verifyReadingGoals};
