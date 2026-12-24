import {rankingDaily,rankingPeriod} from './ranking-policy';
describe('competitive reading policy',()=>{
 it('deduplicates across days and caps aggregate daily credit without changing personal history',()=>{
  const books=[{id:1,totalPages:1000},{id:2,totalPages:1000},{id:3,totalPages:100000}];
  const day='2026-12-20',next='2026-12-21';
  expect(rankingDaily(books,[
   {bookId:1,startPage:1,endPage:400,day},
   {bookId:2,startPage:1,endPage:400,day},
   {bookId:3,startPage:1,endPage:99999,day},
   {bookId:1,startPage:1,endPage:450,day:next},
   {bookId:1,startPage:1,endPage:450,day:next}
  ])).toEqual([{day,pages:500},{day:next,pages:50}]);
 });
 it('validates periods',()=>{expect(rankingPeriod('weekly')).toBe('weekly');expect(rankingPeriod('monthly')).toBe('monthly');expect(rankingPeriod('invalid')).toBe('all_time');});
});
