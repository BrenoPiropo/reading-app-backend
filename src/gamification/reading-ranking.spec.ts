import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { readGlobalRanking,rankingPageLimit } from './reading-ranking';
import { ReadingRankingParticipationDto } from './dto/reading-ranking.dto';
import { GamificationService } from './gamification.service';

describe('global reading ranking',()=>{
  it('requires explicit opt-in or opt-out, never an implicit string',()=>{
    for(const participating of [true,false])expect(validateSync(plainToInstance(ReadingRankingParticipationDto,{participating}))).toEqual([]);
    for(const participating of [null,undefined,'true',1])expect(validateSync(plainToInstance(ReadingRankingParticipationDto,{participating})).length).toBeGreaterThan(0);
  });
  it('limits returned rows, provides own position outside top and exposes only safe fields',async()=>{
    const query=jest.fn().mockResolvedValueOnce([{participating:1,pages:'32'}]).mockResolvedValueOnce([
      {id:2,name:'Reader',pages:'90',position:'1',listOrder:1,email:'private'},
      {id:3,name:'Self',pages:'32',position:'5',listOrder:5,email:'private'}]);
    const db={transaction:jest.fn(async (_isolation,action)=>action({query}))};
    expect(await readGlobalRanking(db as never,3,1)).toEqual({metric:'unique_pages',period:'all_time',rows:[{id:2,name:'Reader',pages:90,position:1}],me:{participating:true,pages:32,position:5}});
    expect(query.mock.calls[1][0]).toContain('u.reading_ranking_enabled=1');expect(query.mock.calls[1][0]).toContain('ranking_daily');expect(query.mock.calls[1][0]).toContain('RANK() OVER');
    expect(query.mock.calls[1][1]).toEqual([1,3,3,3]);
    expect(rankingPageLimit(999)).toBe(100);expect(rankingPageLimit('invalid')).toBe(100);
  });
  it('a private reader sees their own pages but has no public position',async()=>{
    const q=jest.fn().mockResolvedValueOnce([{participating:0,pages:50}]).mockResolvedValueOnce([]);
    const db={transaction:jest.fn(async (_isolation,action)=>action({query:q}))};
    expect(await readGlobalRanking(db as never,1,100)).toMatchObject({rows:[],me:{participating:false,pages:50,position:null}});
  });
  it('opt-out does not require recomputing history and only modifies the authenticated user',async()=>{
    const query=jest.fn().mockResolvedValue({affectedRows:1});const service=new GamificationService({query} as never);
    const sync=jest.spyOn(service,'synchronize').mockResolvedValue(undefined);
    await service.setRankingParticipation(4,false);expect(sync).not.toHaveBeenCalled();expect(query).toHaveBeenLastCalledWith(expect.stringContaining('WHERE id=?'),[0,4]);
    await service.setRankingParticipation(4,true);expect(sync).toHaveBeenCalledWith(4);expect(query).toHaveBeenLastCalledWith(expect.stringContaining('WHERE id=?'),[1,4]);
  });
});
