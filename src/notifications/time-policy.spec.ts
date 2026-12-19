import { inactivityEligible,meetingInstant } from './time-policy';
describe('notification civil time rules',()=>{
  it('maps local Brazil and offset zones to UTC correctly',()=>{
    expect(meetingInstant('2026-12-20','10:00','America/Sao_Paulo').toISOString()).toBe('2026-12-20T13:00:00.000Z');
    expect(meetingInstant('2026-12-20','10:00','Asia/Kolkata').toISOString()).toBe('2026-12-20T04:30:00.000Z');
  });
  it('rejects invalid dates and ambiguous or nonexistent DST times',()=>{
    expect(()=>meetingInstant('2026-02-30','10:00','UTC')).toThrow();
    expect(()=>meetingInstant('2026-03-08','02:30','America/New_York')).toThrow();
    expect(()=>meetingInstant('2026-11-01','01:30','America/New_York')).toThrow();
  });
  it('requires one complete civil day and a daytime window, not registration date alone',()=>{
    const created=new Date('2026-12-16T00:00:00Z'),now=new Date('2026-12-19T13:00:00Z');
    expect(inactivityEligible(now,'America/Sao_Paulo',created,'2026-12-17')).toBe(true);
    expect(inactivityEligible(now,'America/Sao_Paulo',created,'2026-12-18')).toBe(false);
    expect(inactivityEligible(new Date('2026-12-19T10:00:00Z'),'America/Sao_Paulo',created,null)).toBe(false);
    expect(inactivityEligible(now,'America/Sao_Paulo',new Date('2026-12-19T00:00:00Z'),null)).toBe(false);
  });
});
