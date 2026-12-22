import {validate} from 'class-validator';
import {plainToInstance} from 'class-transformer';
import {goalPeriods,goalSummary} from './reading-goals';
import {ReadingGoalsDto} from './dto/reading-goals.dto';
import {UsersService} from './users.service';

describe('Personal reading goals',()=>{
  const now=new Date('2026-12-21T13:00:00Z'); // Monday
  it('uses user timezone, Monday weeks, and calendar months including leap years',()=>{
    expect(goalPeriods(new Date('2026-12-21T01:00:00Z'),'America/Sao_Paulo').periods.weekly).toEqual({start:'2026-12-14',end:'2026-12-20'});
    expect(goalPeriods(new Date('2027-01-01T15:00:00Z'),'America/Sao_Paulo').periods.weekly).toEqual({start:'2026-12-28',end:'2027-01-03'});
    expect(goalPeriods(new Date('2028-02-29T15:00:00Z'),'America/Sao_Paulo').periods.monthly.end).toBe('2028-02-29');
  });
  it('adds readings from all books and excludes future dates, independently for each period',()=>{
    const rows=[{readDate:'2026-12-01',pages:50},{readDate:'2026-12-20',pages:30},{readDate:'2026-12-21',pages:'15'},{readDate:'2026-12-21',pages:10},{readDate:'2026-12-22',pages:100}];
    const {goals}=goalSummary({daily:20,weekly:100,monthly:100},now,'America/Sao_Paulo',rows);
    expect(goals.map(g=>[g.pagesRead,g.remaining,g.completed])).toEqual([[25,0,true],[25,75,false],[105,0,true]]);
  });
  it('supports unset weekly/monthly goals and recalculates when sessions are deleted',()=>{
    const targets={daily:20,weekly:null,monthly:null};
    const read=goalSummary(targets,now,undefined,[{readDate:'2026-12-21',pages:25}]);
    expect(read.goals[1]).toMatchObject({pagesRead:25,target:null,remaining:null,completed:false});
    expect(goalSummary(targets,now,undefined,[]).goals[0]).toMatchObject({pagesRead:0,remaining:20,completed:false});
  });
  it('validates integers, ranges, optional targets and required fields without accepting arbitrary account ids',async()=>{
    const check=(body:object)=>validate(plainToInstance(ReadingGoalsDto,body),{whitelist:true,forbidNonWhitelisted:true});
    expect(await check({daily:20,weekly:140,monthly:600})).toHaveLength(0);
    expect(await check({daily:20,weekly:null,monthly:null})).toHaveLength(0);
    for(const body of [{daily:0,weekly:null,monthly:null},{daily:20,monthly:100},{daily:'20',weekly:20,monthly:30},{daily:20,weekly:3501,monthly:10},{daily:20,weekly:20,monthly:15501},{daily:20,weekly:1.5,monthly:100},{daily:20,weekly:20,monthly:30,userId:7}])expect((await check(body)).length).toBeGreaterThan(0);
  });
  it('queries only authenticated owner, batches the date window and stores the three targets together',async()=>{
    const repo={findOneBy:jest.fn().mockResolvedValue({id:7,dailyGoalPages:20,weeklyGoalPages:100,monthlyGoalPages:400,timeZone:'America/Sao_Paulo'}),update:jest.fn().mockResolvedValue({affected:1})};
    const manager={getRepository:()=>repo,query:jest.fn().mockResolvedValue([])};
    const service=new UsersService({manager:{transaction:async(_level:string,run:any)=>run(manager)}} as any);
    jest.useFakeTimers().setSystemTime(now);
    try{
      await service.readingGoals(7);
      expect(manager.query).toHaveBeenCalledWith(expect.stringContaining('WHERE b.users_Id=?'),[7,'2026-12-01','2026-12-21']);
      await service.saveReadingGoals(7,{daily:10,weekly:50,monthly:200});
      expect(repo.update).toHaveBeenCalledWith({id:7},{dailyGoalPages:10,weeklyGoalPages:50,monthlyGoalPages:200});
    }finally{jest.useRealTimers();}
  });
});
