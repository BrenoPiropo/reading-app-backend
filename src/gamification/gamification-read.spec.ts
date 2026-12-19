import { GamificationService } from './gamification.service';
describe('gamification read projection',()=>{
  it('profile reads one consistent snapshot with exactly three SELECTs and no data writes',async()=>{
    const query=jest.fn().mockResolvedValueOnce([{totalXp:100,stats:{totalBooks:1}}]).mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    const db={transaction:jest.fn(async (_isolation,action)=>action({query}))};
    const service=new GamificationService(db as never);
    expect(await service.profile(1)).toMatchObject({totalXp:100,stats:{totalBooks:1}});
    expect(query).toHaveBeenCalledTimes(3);
    expect(query.mock.calls.every(([sql])=>sql.startsWith('SELECT'))).toBe(true);
  });
});
