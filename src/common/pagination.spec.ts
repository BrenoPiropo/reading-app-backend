import { decodeCursor,encodeCursor,idCursor,datedCursor,pageLimit,pageOf } from './pagination';
describe('FS-23 cursor primitives',()=>{
 it('bounds page sizes, rejects malformed cursors',()=>{
  expect(pageLimit()).toBe(25);expect(pageLimit('100')).toBe(100);
  for(const invalid of ['0','101','1.2','-1','bad'])expect(()=>pageLimit(invalid)).toThrow();
  expect(()=>idCursor('bad')).toThrow();expect(()=>idCursor(encodeCursor([-1]))).toThrow();
 });
 it('preserves exact microsecond timestamp and numeric/UUID tie break',()=>{
  const date='2026-12-18 12:00:00.123456',id='12345678-1234-1234-1234-123456789012';
  expect(datedCursor(encodeCursor([date,id]),true)).toEqual({date,id});
  expect(datedCursor(encodeCursor(['2026-12-18',10]))).toEqual({date:'2026-12-18',id:10});
  expect(decodeCursor(encodeCursor([date,10]),2)).toEqual([date,10]);
 });
 it('only emits next cursor when there is another item',()=>{
  expect(pageOf([3,2,1],2,n=>encodeCursor([n]))).toEqual({items:[3,2],nextCursor:encodeCursor([2])});
  expect(pageOf([1],2,n=>encodeCursor([n]))).toEqual({items:[1],nextCursor:null});
 });
});
