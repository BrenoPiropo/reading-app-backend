import { orderInsights,orderSessions } from './history-order';
import { publicBook } from './book-response';
import { Book } from './entities/book.entity';
describe('stable history response order (FS-20)',()=>{
  const sessions=[{id:1,readAt:'2026-12-17'},{id:3,readAt:'2026-12-18'},{id:2,readAt:'2026-12-18'}];
  const insights=[{id:2,createdAt:new Date('2026-12-19T00:00:00Z'),sessionId:3},{id:1,createdAt:new Date('2026-12-19T00:00:00Z'),sessionId:null},{id:4,createdAt:new Date('2026-12-17T00:00:00Z'),sessionId:1}];
  it('orders by civil reading date and id without mutating inputs',()=>{
    expect(orderSessions(sessions).map(s=>s.id)).toEqual([3,2,1]);
    expect(sessions.map(s=>s.id)).toEqual([1,3,2]);
  });
  it('orders insights by timestamp and id while preserving session ids',()=>{
    expect(orderInsights(insights).map(i=>[i.id,i.sessionId])).toEqual([[2,3],[1,null],[4,1]]);
  });
  it('projects the same ordering for book details even for shuffled repository relations',()=>{
    const view=publicBook({id:5,sessions,insights} as unknown as Book);
    expect(view.sessions.map(s=>s.id)).toEqual([3,2,1]);
    expect(view.insights.map(i=>[i.id,i.sessionId])).toEqual([[2,3],[1,null],[4,1]]);
  });
});
