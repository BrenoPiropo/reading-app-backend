const assert=require('node:assert/strict');
async function verifyBookCatalog(request,{tokenA,tokenB,suffix}){
  const data={title:'FS09 Work '+suffix,author:'Catalog Author',totalPages:120};
  const create=(body,status=201,token=tokenA)=>request('/books',status,'POST',body,token);
  const detail=id=>request('/books/'+id,200,'GET',undefined,tokenA);
  const edit=(id,body,status=200,token=tokenA)=>request('/books/'+id,status,'PATCH',body,token);
  const shelf=()=>request('/books',200,'GET',undefined,tokenA);
  // Unknown total, malformed metadata, ISBN, and work keys are rejected.
  for(const body of [{...data,totalPages:0},{...data,totalPages:undefined},{...data,title:'  '},{...data,isbn:'9780306406158'},{...data,editionKey:'OL123W'}]) await create(body,400);
  // Manual normalization + concurrent submission; different pagination is a separate manual edition.
  const [m1,m2]=await Promise.all([create(data), create({...data,title:'  '+data.title.toUpperCase()+'  ',author:' Catalog   Author '})]);
  assert.equal(m1.id,m2.id);
  const manualOther=await create({...data,totalPages:121});
  assert.notEqual(manualOther.id,m1.id);
  // Same ISBN in 10 and 13 forms; later associate a concrete edition alias.
  const [a,b]=await Promise.all([create({...data,isbn:'0-306-40615-2'}),create({...data,isbn:'9780306406157'})]);
  assert.equal(a.id,b.id);assert.equal(a.isbn,'9780306406157');assert.equal(a.manualKey,undefined);
  const aliased=await create({...data,isbn:'9780306406157',editionKey:'/books/OL123M'});
  assert.equal(aliased.id,a.id);assert.equal(aliased.editionKey,'OL123M');
  const aliasOnly=await request('/books/external',201,'POST',{...data,externalId:'OL123M'},tokenA);
  assert.equal(aliasOnly.id,a.id);
  // Different editions of the same work must stay distinct.
  const other=await create({...data,isbn:'9780804429573',editionKey:'OL124M'});
  assert.notEqual(other.id,a.id);
  await create({...data,isbn:'9780306406157',editionKey:'OL124M'},409);
  await request('/books/external',400,'POST',{...data,externalId:'OL123W'},tokenA);
  await request('/books/external',400,'POST',{...data,externalId:'OL123M',editionKey:'OL124M'},tokenA);
  const third=await create({...data,isbn:'9780306406157'},201,tokenB);
  assert.notEqual(third.id,a.id);
  await edit(a.id,{title:'Unauthorized'},404,tokenB);
  const session=await request('/sessions',201,'POST',{bookId:a.id,startPage:1,endPage:80,readAt:'2026-12-19'},tokenA);
  const edited=await edit(a.id,{title:'Corrected title '+suffix,author:'Corrected author',totalPages:125});
  assert.equal(edited.currentPage,80);
  await edit(a.id,{totalPages:79},400);
  await edit(a.id,{isbn:'9780804429573'},409);
  await edit(a.id,{editionKey:'OL124M'},409);
  await edit(m1.id,{totalPages:121},409);
  const replay=await create({...data,isbn:'9780306406157',editionKey:'OL123M'});
  assert.equal(replay.id,a.id);assert.equal(replay.currentPage,80);assert.equal(replay.title,edited.title);assert.equal(replay.totalPages,125);
  const book=await detail(a.id);
  assert.equal(book.sessions[0].id,session.id);
  assert.equal(book.readingMetrics.pagesRead,80);
  assert.equal((await shelf()).filter(b=>[m1.id,manualOther.id,a.id,other.id].includes(b.id)).length,4);
  console.log('FS-09: validation, concurrent manual/ISBN replay, alias resolution, distinct editions, user isolation, edit conflict and preserved progress verified.');
}
module.exports={verifyBookCatalog};
