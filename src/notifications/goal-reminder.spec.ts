import {dailyGoalReminderEligible} from './time-policy';
describe('daily goal reminder',()=>{
 it('uses local evening and stops at target',()=>{
  const at=new Date('2026-12-22T21:00:00Z'),zone='America/Sao_Paulo';
  expect(dailyGoalReminderEligible(at,zone,20,10)).toBe(true);
  expect(dailyGoalReminderEligible(at,zone,20,20)).toBe(false);
  expect(dailyGoalReminderEligible(at,'UTC',20,10)).toBe(false);
  expect(dailyGoalReminderEligible(at,'bad zone',20,10)).toBe(false);
 });
});
