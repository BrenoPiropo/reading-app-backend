import { readingMetrics } from '../books/reading-metrics';
export interface XpEvent { key:string; type:string; amount:number; metadata:Record<string,unknown> }
export function calculateXp(books:any[],sessions:any[],reviews:any[],insights:any[]) {
  const events:XpEvent[]=[];
  let pages=0,unique=0,position=0,finished=0,productive=0,reviewCount=0,insightCount=0;
  const group=(rows:any[])=>{const map=new Map<number,any[]>();for(const row of rows){const id=Number(row.bookId);const group=map.get(id)??[];group.push(row);map.set(id,group);}return map;};
  const bySession=group(sessions),byReview=group(reviews),byInsight=group(insights);
  for(const book of books) {
    const id=Number(book.id),total=Number(book.totalPages);
    const ranges=(bySession.get(id)||[]).map(s=>({startPage:Number(s.startPage),endPage:Number(s.endPage),day:String(s.day)}));
    const m=readingMetrics(total,Number(book.currentPage),ranges);
    pages+=m.pagesRead;unique+=m.uniquePagesRead;position+=m.position;
    // One productive session metric per book/day, only when it adds previously unread pages.
    const days=new Map<string,typeof ranges>();for(const r of ranges){const group=days.get(r.day)??[];group.push(r);days.set(r.day,group);}
    let covered:typeof ranges=[];let previous=0;
    for(const day of [...days.keys()].sort()){covered=covered.concat(days.get(day)??[]);const next=readingMetrics(total,0,covered).uniquePagesRead;if(next>previous)productive++;previous=next;}
    if(m.uniquePagesRead>0)events.push({key:'pages:'+id,type:'READING_SESSION',amount:Math.min(2000,m.uniquePagesRead*2),metadata:{bookId:id,pages:m.uniquePagesRead}});
    if(total>0&&m.uniquePagesRead===total){finished++;events.push({key:'book-finished:'+id,type:'BOOK_FINISHED',amount:250,metadata:{bookId:id}});}
    if((byReview.get(id)||[]).length){reviewCount++;events.push({key:'review-book:'+id,type:'REVIEW_CREATED',amount:150,metadata:{bookId:id}});}
    const notes=new Set((byInsight.get(id)||[]).map(i=>String(i.content).trim().replace(/\s+/g,' ').toLowerCase()).filter(Boolean));
    const capped=Math.min(5,notes.size);insightCount+=capped;
    if(capped)events.push({key:'insights-book:'+id,type:'INSIGHT_CREATED',amount:capped*50,metadata:{bookId:id,count:capped}});
  }
  return {events,stats:{totalBooks:books.length,booksFinished:finished,totalPagesRead:pages,uniquePagesRead:unique,totalPosition:position},metrics:{sessions:productive,reviews:reviewCount,finished,insights:insightCount,pages:unique,books:books.length} as Record<string,number>};
}
