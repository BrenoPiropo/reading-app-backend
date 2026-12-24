import {isCivilDate} from '../books/reading-metrics';
export const MAX_RANKING_PAGES_PER_DAY=500,MAX_RANKING_BOOK_PAGES=10000;
export type RankingPeriod='all_time'|'weekly'|'monthly';
export function rankingPeriod(value:unknown):RankingPeriod{return value==='weekly'||value==='monthly'?value:'all_time';}
// Personal reading history is unchanged. Only newly covered pages from plausible books
// qualify for the competitive ranking. Excess daily pages are deliberately not carried forward.
export function rankingDaily(books:{id:number;totalPages:number}[],sessions:{bookId:number;startPage:number;endPage:number;day:string}[]){
 const limits=new Map(books.filter(b=>Number(b.totalPages)>0&&Number(b.totalPages)<=MAX_RANKING_BOOK_PAGES).map(b=>[Number(b.id),Number(b.totalPages)]));
 const byBook=new Map<number,Map<string,{startPage:number;endPage:number}[]>>();
 for(const s of sessions){const id=Number(s.bookId);if(!limits.has(id)||!isCivilDate(s.day))continue;const days=byBook.get(id)??new Map();const ranges=days.get(s.day)??[];ranges.push({startPage:Number(s.startPage),endPage:Number(s.endPage)});days.set(s.day,ranges);byBook.set(id,days);}
 const totals=new Map<string,number>();
 for(const [id,days] of byBook){
  const limit=limits.get(id)!;
  const next=Uint32Array.from({length:limit+2},(_,i)=>i);
  // Successor union-find skips already credited pages, keeping repeated history cheap.
  function find(page:number){let root=page;while(next[root]!==root)root=next[root];while(next[page]!==page){const n=next[page];next[page]=root;page=n;}return root;}
  for(const day of [...days.keys()].sort()){
   let credit=0;
   for(const range of days.get(day)!){
    if(!Number.isInteger(range.startPage)||!Number.isInteger(range.endPage)||range.startPage<0)continue;
    const first=Math.max(1,range.startPage),last=Math.min(limit,range.endPage);
    if(first>last)continue;
    for(let page=find(first);page<=last;page=find(page)){credit++;next[page]=find(page+1);}
   }
   totals.set(day,(totals.get(day)??0)+credit);
  }
 }
 return [...totals].sort(([a],[b])=>a.localeCompare(b)).map(([day,pages])=>({day,pages:Math.min(MAX_RANKING_PAGES_PER_DAY,pages)})).filter(d=>d.pages>0);
}
