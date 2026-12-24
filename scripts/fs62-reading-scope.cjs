const assert=require('node:assert/strict');
async function verifyReadingScope(request,{token,bookId}){
 for(const route of ['/feed','/feed/page','/clubs','/clubs/page','/gamification/leaderboard','/gamification/users/1/profile']) await request(route,403,'GET',undefined,token);
 await request('/clubs',403,'POST',{name:'Not allowed'},token);
 await request('/users/me/privacy',403,'PATCH',{publicProfile:true},token);
 const note=await request('/insights',201,'POST',{bookId,content:'Private QA annotation only',page:1},token);
 const review=await request('/reviews',201,'POST',{bookId,rating:5,content:'Private QA review only'},token);
 await request('/insights/'+note.id+'/visibility',403,'PATCH',{isPublic:true},token);
 await request('/reviews/'+review.id+'/visibility',403,'PATCH',{isPublic:true},token);
 const profile=await request('/gamification/profile',200,'GET',undefined,token);assert.ok(profile);
 await request('/clubs/mine',200,'GET',undefined,token);
 const result=await request('/insights/book/'+bookId,200,'GET',undefined,token);
 assert.equal(result.find(x=>x.id===note.id).isPublic,false);
 const second=await request('/books',201,'POST',{title:'Literal 100%_ QA',author:'Filtro Técnico',totalPages:100},token);
 const third=await request('/books',201,'POST',{title:'Literal 100XX QA',author:'Filtro Técnico',totalPages:110},token);
 const found=await request('/books/page?q=100%25_',200,'GET',undefined,token);assert.deepEqual(found.items.map(x=>x.id),[second.id]);
 const author=await request('/books/page?q=Filtro&status=to_read&limit=1',200,'GET',undefined,token);assert.equal(author.items.length,1);assert.ok(author.nextCursor);
 const more=await request('/books/page?q=Filtro&status=to_read&limit=1&cursor='+encodeURIComponent(author.nextCursor),200,'GET',undefined,token);assert.equal(more.items.length,1);assert.notEqual(more.items[0].id,author.items[0].id);
 await request('/books/page?status=invalid',400,'GET',undefined,token);
 await request('/books/page?q='+('a'.repeat(121)),400,'GET',undefined,token);
 const search=await request('/insights/book/'+bookId+'/page?q=annotation',200,'GET',undefined,token);assert.deepEqual(search.items.map(x=>x.id),[note.id]);
 const miss=await request('/insights/book/'+bookId+'/page?q=unmatched',200,'GET',undefined,token);assert.equal(miss.items.length,0);
 console.log('FE06/FE13 real SQL filters: escaped LIKE, pagination, book status and notes passed.');
 console.log('FS62 reading-only: social blocked, private content and XP available.');
}
module.exports={verifyReadingScope};
