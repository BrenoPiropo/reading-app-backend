import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';

type Source = 'openLibrary' | 'googleBooks' | 'brasilApi';
export type CatalogBook = {id:string; key:string; title:string; author:string; coverUrl:string|null; isbn:string|null; totalPages:number; firstPublishYear:number|null; editionKey?:string; editionCount?:number; languages?:string[]; publisher?:string; publishDate?:string; source:Source; sourceUrl?:string; concrete?:boolean};
const providers:Source[]=['openLibrary','googleBooks','brasilApi'];
const googleEnabled=()=>process.env.CATALOG_GOOGLE_ENABLED==='true'&&!!process.env.GOOGLE_BOOKS_API_KEY;
type State={requests:number;errors:number;rateLimited:number;cacheHits:number;skipped:number;failures:number;until:number;next:number;active:number;times:number[]};
const states=Object.fromEntries(providers.map(p=>[p,{requests:0,errors:0,rateLimited:0,cacheHits:0,skipped:0,failures:0,until:0,next:0,active:0,times:[]}])) as unknown as Record<Source,State>;
export function catalogMetrics(){return providers.map(provider=>{const s=states[provider],t=[...s.times].sort((a,b)=>a-b);return {provider,requests:s.requests,errors:s.errors,rateLimited:s.rateLimited,cacheHits:s.cacheHits,skipped:s.skipped,p95Ms:t.length?t[Math.ceil(t.length*.95)-1]:null,state:provider==='googleBooks'&&!googleEnabled()?'disabled':s.until>Date.now()?'open':'closed'};});}
const str=(x:unknown)=>typeof x==='string'?x.trim().slice(0,500):'';
const arr=(x:unknown):any[]=>Array.isArray(x)?x:[];
const pages=(x:unknown)=>typeof x==='number'&&Number.isSafeInteger(x)&&x>0?x:0;
const year=(x:unknown)=>typeof x==='number'&&Number.isInteger(x)?x:null;
export function isbn13(value:unknown):string|null{
 const s=str(value).replace(/[ -]/g,'').toUpperCase();
 if(/^\d{9}[\dX]$/.test(s)&&[...s].reduce((a,c,i)=>a+(c==='X'?10:Number(c))*(10-i),0)%11===0){const base='978'+s.slice(0,9);return base+((10-[...base].reduce((a,c,i)=>a+Number(c)*(i%2?3:1),0)%10)%10);}
 return /^97[89]\d{10}$/.test(s)&&[...s].reduce((a,c,i)=>a+Number(c)*(i%2?3:1),0)%10===0?s:null;
}
const edition=(v:unknown)=>{const e=str(v).replace(/^\/books\//i,'').toUpperCase();return /^OL\d{1,20}M$/.test(e)?e:undefined;};
const work=(v:unknown)=>{const e=str(v).replace(/^\/works\//i,'').toUpperCase();return /^OL\d{1,20}W$/.test(e)?'/works/'+e:undefined;};
const cover=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0?'https://covers.openlibrary.org/b/id/'+v+'-M.jpg?default=false':null;
const safeUrl=(v:unknown,google=false)=>{try{const u=new URL(str(v));if((google&&u.hostname==='books.google.com'||!google&&u.hostname==='covers.openlibrary.org')&&u.protocol==='http:')u.protocol='https:';return u.protocol==='https:'&&!u.username&&!u.password&&(!google||['books.google.com','books.googleusercontent.com'].includes(u.hostname))?u.href:null;}catch{return null;}};
const langs=(v:unknown)=>arr(v).map(x=>str(typeof x==='string'?x:x?.key)).filter(Boolean);
const priority=(b:CatalogBook)=>{const l=(b.languages??[]).map(x=>x.toLowerCase().replace('/languages/',''));return l.some(x=>['pt-br','pob'].includes(x))?0:l.some(x=>['pt','por','pt-pt'].includes(x))?1:2;};
export function orderEditions(items:CatalogBook[]){const seen=new Set<string>();return items.map((b,i)=>({b,i})).sort((a,b)=>priority(a.b)-priority(b.b)||a.i-b.i).map(x=>x.b).filter(b=>{const k=b.isbn||b.editionKey||b.id;if(seen.has(k))return false;seen.add(k);return true;});}
const fields='key,title,author_name,cover_i,first_publish_year,edition_count,language';
class ProviderUnavailable extends Error {}
@Injectable()
export class CatalogService {
 private cache=new Map<string,{until:number;value:any}>();
 private pending=new Map<string,Promise<any>>();
 private async request(source:Source,url:URL):Promise<any>{
  const s=states[source],now=Date.now(),contact=process.env.CATALOG_CONTACT_EMAIL&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(process.env.CATALOG_CONTACT_EMAIL)?process.env.CATALOG_CONTACT_EMAIL:undefined;
  if(s.until>now||s.active>=3){s.skipped++;throw new ProviderUnavailable();}
  const interval=source==='openLibrary'?(contact?350:1050):source==='brasilApi'?500:200;
  const start=Math.max(now,s.next);if(start-now>1500){s.skipped++;throw new ProviderUnavailable();}s.next=start+interval;s.active++;
  try{
   if(start>now)await new Promise(r=>setTimeout(r,start-now));
   s.requests++;const began=Date.now();
   try{
    const r=await fetch(url,{headers:{Accept:'application/json','User-Agent':contact?'Lethe ('+contact+')':'Lethe'},redirect:'error',signal:AbortSignal.timeout(3200)});
    if(r.status===404){s.failures=0;return null;}
    if(!r.ok){if(r.status===429){s.rateLimited++;const retry=r.headers.get('retry-after');const seconds=Number(retry);const delay=retry&&Number.isFinite(seconds)?seconds*1000:retry?Date.parse(retry)-Date.now():30000;s.until=Date.now()+Math.max(30000,Math.min(300000,Number.isFinite(delay)?delay:30000));}throw new ProviderUnavailable();}
    const data=await r.json();s.failures=0;return data;
   }catch{ s.errors++;if(++s.failures>=3)s.until=Math.max(s.until,Date.now()+30000);throw new ProviderUnavailable(); }
   finally{s.times.push(Date.now()-began);if(s.times.length>100)s.times.shift();}
  }finally{s.active--;}
 }
 private url(origin:string,path:string,params:Record<string,string>={}){const u=new URL(path,origin);for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);return u;}
 private ol(path:string,params:Record<string,string>={}){const email=process.env.CATALOG_CONTACT_EMAIL;return this.request('openLibrary',this.url('https://openlibrary.org',path,{...params,...(email?{email}:{})}));}
 private async memo<T>(source:Source,key:string,fn:()=>Promise<T>):Promise<T>{
  // Google responses are not cached (including by shared gateway).
  if(source==='googleBooks')return fn();
  const k=source+':'+key;const h=this.cache.get(k);if(h&&h.until>Date.now()){states[source].cacheHits++;return h.value;}
  if(this.pending.has(k))return this.pending.get(k)!;
  if(this.pending.size>=100)throw new ProviderUnavailable();
  const p=fn().then(value=>{if(this.cache.size>=500)this.cache.delete(this.cache.keys().next().value!);this.cache.set(k,{value,until:Date.now()+(value===null||Array.isArray(value)&&!value.length?30000:300000)});return value;}).finally(()=>this.pending.delete(k));this.pending.set(k,p);return p;
 }
 private mapWork(d:any):CatalogBook|null{const key=work(d?.key),title=str(d?.title);return key&&title?{id:key,key,title,author:str(arr(d.author_name).join(', '))||'Autor desconhecido',coverUrl:cover(d.cover_i),isbn:null,totalPages:0,firstPublishYear:year(d.first_publish_year),editionCount:pages(d.edition_count),languages:langs(d.language),source:'openLibrary'}:null;}
 private async google(q:string,limit:number,pt:boolean):Promise<CatalogBook[]>{
  const key=process.env.GOOGLE_BOOKS_API_KEY;if(!key||!googleEnabled())throw new ProviderUnavailable();
  const data=await this.request('googleBooks',this.url('https://www.googleapis.com','/books/v1/volumes',{q,maxResults:String(limit),printType:'books',key,...(pt?{langRestrict:'pt'}:{})}));
  return arr(data?.items).flatMap((d:any)=>{const v=d?.volumeInfo,id=str(d?.id);if(!/^[\w-]{1,100}$/.test(id)||!str(v?.title))return [];const isbn=arr(v.industryIdentifiers).map(x=>isbn13(x?.identifier)).find(Boolean)??null;
   return [{id:'google:'+id,key:'google:'+id,title:str(v.title),author:arr(v.authors).join(', ')||'Autor desconhecido',isbn,coverUrl:safeUrl(v.imageLinks?.thumbnail??v.imageLinks?.smallThumbnail,true),totalPages:pages(v.pageCount),firstPublishYear:null,languages:langs([v.language]),publisher:str(v.publisher),publishDate:str(v.publishedDate),source:'googleBooks' as const,sourceUrl:'https://books.google.com/books?id='+encodeURIComponent(id),concrete:true}];
  });
 }
 async search(q:string,limit=15):Promise<CatalogBook[]>{
  q=str(q);if(q.length<2||q.length>180)throw new BadRequestException('Consulta inválida.');limit=Math.min(30,Math.max(1,limit));
  let olOk=false;try{const list=await this.memo('openLibrary','search:'+q.toLowerCase()+':'+limit,async()=>{const d=await this.ol('/search.json',{q,limit:String(limit*2),fields,lang:'pt'});if(!Array.isArray(d?.docs))throw new ProviderUnavailable();return orderEditions(d.docs.map((x:any)=>this.mapWork(x)).filter(Boolean)).slice(0,limit);});olOk=true;if(list.length)return list;}catch{/* fallback */}
  if(googleEnabled()){try{const pt=await this.google(q,limit,true);return pt.length?pt:await this.google(q,limit,false);}catch{/* unavailable */}}
  if(olOk&&!googleEnabled())return [];if(olOk&&googleEnabled())throw new ServiceUnavailableException('Fonte complementar temporariamente indisponível.');throw new ServiceUnavailableException('Catálogo temporariamente indisponível.');
 }
 private async brasil(isbn:string):Promise<CatalogBook|null>{
  if(!/^978(?:65|85)/.test(isbn))return null;
  const d=await this.memo('brasilApi',isbn,()=>this.request('brasilApi',this.url('https://brasilapi.com.br','/api/isbn/v1/'+isbn,{providers:'cbl,mercado-editorial'})));
  if(!d||isbn13(d.isbn)!==isbn||!str(d.title))return null;
  return {id:'isbn:'+isbn,key:'isbn:'+isbn,title:str(d.title),author:str(arr(d.authors).join(', '))||'Autor desconhecido',isbn,coverUrl:safeUrl(d.cover_url),totalPages:pages(d.page_count),firstPublishYear:null,publisher:str(d.publisher),languages:langs([d.language]),source:'brasilApi',concrete:true};
 }
 private async olIsbn(isbn:string):Promise<CatalogBook|null>{
  const d=await this.memo('openLibrary','isbn:'+isbn,()=>this.ol('/api/books',{bibkeys:'ISBN:'+isbn,jscmd:'data',format:'json'}));const b=d?.['ISBN:'+isbn];
  if(!b||!str(b.title)||!arr(b.identifiers?.isbn_13).concat(arr(b.identifiers?.isbn_10)).some(x=>isbn13(x)===isbn))return null;
  const e=arr(b.identifiers?.openlibrary).map(edition).find(Boolean);
  return {id:e??'isbn:'+isbn,key:'isbn:'+isbn,editionKey:e,title:str(b.title),author:str(arr(b.authors).map(a=>a.name).join(', '))||'Autor desconhecido',isbn,coverUrl:safeUrl(b.cover?.medium??b.cover?.large),totalPages:pages(b.number_of_pages),firstPublishYear:null,source:'openLibrary',concrete:true,publisher:str(arr(b.publishers).map(p=>p.name).join(', ')),publishDate:str(b.publish_date)};
 }
 async byIsbn(value:string,allowGoogle=true):Promise<CatalogBook|null>{
  const isbn=isbn13(value);if(!isbn)throw new BadRequestException('ISBN inválido.');
  const results=await Promise.allSettled([this.olIsbn(isbn),this.brasil(isbn)]);
  const books=results.flatMap(r=>r.status==='fulfilled'&&r.value?[r.value]:[]);
  // Only the same validated ISBN can enrich a missing cover.
  if(books.length){const b=books[0];return {...b,coverUrl:b.coverUrl??books.find(x=>x.coverUrl)?.coverUrl??null};}
  if(allowGoogle&&googleEnabled()){try{return (await this.google('isbn:'+isbn,10,false)).find(b=>b.isbn===isbn)??null;}catch{/* unavailable */}}
  if(results[0].status==='rejected'||results[1].status==='rejected')throw new ServiceUnavailableException('Catálogo temporariamente indisponível.');return null;
 }
 async editions(key:string,author:string):Promise<CatalogBook[]>{
  const w=work(key);if(!w)throw new BadRequestException('Obra inválida.');
  try{return await this.memo('openLibrary','editions:'+w,async()=>{const d=await this.ol(w+'/editions.json',{limit:'50'});if(!Array.isArray(d?.entries))throw new ProviderUnavailable();return orderEditions(d.entries.flatMap((b:any)=>{const e=edition(b?.key);if(!e||!str(b.title)||arr(b.works).length&&!arr(b.works).some(x=>work(x.key)===w))return [];const isbn=arr(b.isbn_13).concat(arr(b.isbn_10)).map(isbn13).find(Boolean)??null;return [{id:e,key:w,editionKey:e,title:str(b.title),author:'',isbn,coverUrl:arr(b.covers).map(cover).find(Boolean)??null,totalPages:pages(b.number_of_pages),firstPublishYear:null,languages:langs(b.languages),publisher:str(arr(b.publishers).join(', ')),publishDate:str(b.publish_date),source:'openLibrary' as const,concrete:true}];}));}).then(items=>items.map(b=>({...b,author:str(author)||'Autor desconhecido'})));}catch{throw new ServiceUnavailableException('Edições temporariamente indisponíveis.');}
 }
 async resolveCover(e?:string,i?:string,k?:string):Promise<string|null>{
  const ed=edition(e),isbn=isbn13(i),w=work(k);
  if(ed){try{const d=await this.memo('openLibrary','cover:'+ed,()=>this.ol('/books/'+ed+'.json'));const url=edition(d?.key)===ed?arr(d.covers).map(cover).find(Boolean):null;if(url)return url;if(isbn&&arr(d?.isbn_13).concat(arr(d?.isbn_10)).some(x=>isbn13(x)===isbn))return (await this.byIsbn(isbn,false))?.coverUrl??null;return null;}catch{throw new ServiceUnavailableException('Capas temporariamente indisponíveis.');}}
  if(isbn)return (await this.byIsbn(isbn,false))?.coverUrl??null;
  if(w){try{const d=await this.memo('openLibrary','cover:'+w,()=>this.ol(w+'.json'));return work(d?.key)===w?arr(d.covers).map(cover).find(Boolean)??null:null;}catch{throw new ServiceUnavailableException('Capas temporariamente indisponíveis.');}}
  throw new BadRequestException('Identificador inválido.');
 }
}
