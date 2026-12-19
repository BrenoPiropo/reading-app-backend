import { calculateXp } from './xp-policy';
describe('revocable XP policy',()=>{
  const book={id:1,totalPages:100,currentPage:100};
  const session=(startPage:number,endPage:number,day='2026-12-19')=>({bookId:1,startPage,endPage,day});
  it('does not reward manual completion or repeated pages',()=>{
    const empty=calculateXp([book],[],[],[]);expect(empty.events).toEqual([]);
    const result=calculateXp([book],[session(1,10),session(1,10,'2026-12-20')],[],[]);
    expect(result.stats.totalPagesRead).toBe(20);expect(result.stats.uniquePagesRead).toBe(10);expect(result.metrics.sessions).toBe(1);expect(result.events[0].amount).toBe(20);expect(result.stats.booksFinished).toBe(0);
  });
  it('rewards full coverage and reverses when coverage removed',()=>{
    const full=calculateXp([book],[session(1,50),session(51,100,'2026-12-20')],[],[]);
    expect(full.events.map(e=>e.amount)).toEqual([200,250]);
    expect(calculateXp([book],[session(1,50)],[],[]).events.map(e=>e.amount)).toEqual([100]);
  });
  it('caps duplicate notes and review credit per book',()=>{
    const notes=Array.from({length:10},(_,i)=>({bookId:1,content:'Note '+i}));
    const result=calculateXp([book],[],[{bookId:1},{bookId:1}],[...notes,{bookId:1,content:'NOTE 1'}]);
    expect(result.metrics.insights).toBe(5);expect(result.metrics.reviews).toBe(1);expect(result.events.map(e=>e.amount)).toEqual([150,250]);
  });
});
