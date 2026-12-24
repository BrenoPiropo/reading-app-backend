import { CatalogService, isbn13, orderEditions, catalogMetrics, CatalogBook } from './catalog.service';
describe('catalog gateway',()=>{
 const oldFetch=global.fetch, originalKey=process.env.GOOGLE_BOOKS_API_KEY, originalEnabled=process.env.CATALOG_GOOGLE_ENABLED;
 const book=(id:string,lang:string,isbn:string|null=null):CatalogBook=>({id,key:id,title:id,author:'A',coverUrl:null,isbn,totalPages:0,firstPublishYear:null,languages:[lang],source:'openLibrary'});
 afterEach(()=>{global.fetch=oldFetch;if(originalKey===undefined)delete process.env.GOOGLE_BOOKS_API_KEY;else process.env.GOOGLE_BOOKS_API_KEY=originalKey;if(originalEnabled===undefined)delete process.env.CATALOG_GOOGLE_ENABLED;else process.env.CATALOG_GOOGLE_ENABLED=originalEnabled;});
 it('canonicalizes ISBN10 and verifies checksums and prefixes',()=>{
  expect(isbn13('0-306-40615-2')).toBe('9780306406157');expect(isbn13('9780306406158')).toBeNull();expect(isbn13('0000000000000')).toBeNull();
 });
 it('ranks Brazilian language first and deduplicates only concrete ISBN',()=>{
  expect(orderEditions([book('en','eng'),book('pt','por','9780306406157'),book('br','pt-br'),book('duplicate','eng','9780306406157')]).map(b=>b.id)).toEqual(['br','pt','en']);
 });
 it('normalizes search, coalesces requests, caches the successful response and never exposes key',async()=>{
  const fake=jest.fn(async()=>new Response(JSON.stringify({docs:[{key:'/works/OL1W',title:'English',language:['eng']},{key:'/works/OL2W',title:'Portuguese',language:['por'],cover_i:12}]})));
  global.fetch=fake as any;const svc=new CatalogService();
  const [a,b]=await Promise.all([svc.search('books',10),svc.search('books',10)]);
  expect(a).toEqual(b);expect(a[0].id).toBe('/works/OL2W');expect(a[0].coverUrl).toContain('/12-M.jpg');await svc.search('books',10);expect(fake).toHaveBeenCalledTimes(1);
  expect(catalogMetrics()).toEqual(expect.arrayContaining([expect.objectContaining({provider:'openLibrary',cacheHits:expect.any(Number)})]));
 });
 it('uses Brazilian provider by exact ISBN and never trusts a mismatched response',async()=>{
  const isbn='9788535909555';
  const fake=jest.fn(async(url:URL)=>new Response(JSON.stringify(url.hostname==='brasilapi.com.br'?{isbn,title:'A revolução dos bichos',authors:['George Orwell'],page_count:152,cover_url:'https://example.org/cover.jpg'}:{})));
  global.fetch=fake as any;const svc=new CatalogService();const b=await svc.byIsbn(isbn);
  expect(b).toMatchObject({isbn,title:'A revolução dos bichos',source:'brasilApi',concrete:true});expect(fake.mock.calls.some(([u])=>u.hostname==='brasilapi.com.br'&&u.searchParams.get('providers')==='cbl,mercado-editorial')).toBe(true);
 });
 it('falls back to Google only when enabled, preserves ordering and avoids caching',async()=>{
  process.env.GOOGLE_BOOKS_API_KEY='test-secret';process.env.CATALOG_GOOGLE_ENABLED='true';
  const fake=jest.fn(async(url:URL)=>new Response(JSON.stringify(url.hostname==='openlibrary.org'?{docs:[]}:{items:[{id:'g1',volumeInfo:{title:'First',language:'en'}},{id:'g2',volumeInfo:{title:'Second',language:'pt',imageLinks:{thumbnail:'http://books.google.com/books?id=g2'}}}]})));
  global.fetch=fake as any;const svc=new CatalogService();const a=await svc.search('rare books',10);expect(a.map(b=>b.id)).toEqual(['google:g1','google:g2']);expect(a[1].coverUrl).toMatch(/^https:/);expect(JSON.stringify(a)).not.toContain('test-secret');await svc.search('rare books',10);expect(fake.mock.calls.filter(([u])=>u.hostname==='www.googleapis.com')).toHaveLength(2);
 });
 it('rejects an invalid ISBN and arbitrary identity URL before touching upstream',async()=>{
  const fake=jest.fn();global.fetch=fake as any;const svc=new CatalogService();await expect(svc.byIsbn('123')).rejects.toThrow();await expect(svc.resolveCover(undefined,undefined,'https://example.org')).rejects.toThrow();expect(fake).not.toHaveBeenCalled();
 });
 it('opens circuit on 429 and does not cache failure as empty',async()=>{
  delete process.env.CATALOG_GOOGLE_ENABLED;const fake=jest.fn(async()=>new Response('{}',{status:429,headers:{'Retry-After':'60'}}));global.fetch=fake as any;const svc=new CatalogService();
  await expect(svc.search('rate limit test')).rejects.toThrow();await expect(svc.search('other test')).rejects.toThrow();expect(fake).toHaveBeenCalledTimes(1);expect(catalogMetrics().find(p=>p.provider==='openLibrary')?.state).toBe('open');
 });
});
