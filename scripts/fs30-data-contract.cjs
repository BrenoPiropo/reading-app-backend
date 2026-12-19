const assert=require('node:assert/strict');
async function verifyDataPolicy(request,{bookA,bookB,tokenA,tokenB,userA,userB,password},conn){
 const get=(route,t=tokenA,status=200)=>request(route,status,'GET',undefined,t);
 const post=(route,body,t=tokenA)=>request(route,201,'POST',body,t);
 const me=await post('/insights',{bookId:bookB.id,content:'My private export note'},tokenB);
 await post('/sessions',{bookId:bookB.id,startPage:1,endPage:4,readAt:'2026-12-19'},tokenB);
 const exportB=await get('/users/me/export',tokenB);
 assert.equal(exportB.profile.id,userB);assert.ok(exportB.books.some(b=>b.id===bookB.id));assert.ok(!exportB.books.some(b=>b.id===bookA.id));assert.ok(exportB.insights.some(i=>i.id===me.id));
 assert.ok(!JSON.stringify(exportB).includes('password'));assert.ok(!JSON.stringify(exportB).includes('authVersion'));
 await request('/users/'+userB,403,'DELETE',{currentPassword:password},tokenA);
 await request('/users/'+userB,403,'DELETE',{currentPassword:'incorrect'},tokenB);
 await request('/users/'+userB,200,'DELETE',{currentPassword:password},tokenB);
 await get('/users/me/export',tokenB,401);await get('/books/'+bookA.id,tokenA);
 const [[counts]]=await conn.query('SELECT (SELECT COUNT(*) FROM users WHERE id=?) users,(SELECT COUNT(*) FROM books WHERE users_Id=?) books,(SELECT COUNT(*) FROM reading_sessions WHERE book_id=?) sessions,(SELECT COUNT(*) FROM insights WHERE book_id=?) insights',[userB,userB,bookB.id,bookB.id]);
 assert.deepEqual(Object.values(counts).map(Number),[0,0,0,0]);
 console.log('FS-30: own export, no cross-account access, password confirmation, deletion cascade and invalidated token verified.');
}
module.exports={verifyDataPolicy};
