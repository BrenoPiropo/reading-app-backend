import { isCivilDate, readingMetrics } from './reading-metrics';

describe('FS-07 reading rules', () => {
  it.each(['2024-02-29', '2026-12-19'])('accepts civil date %s', value => expect(isCivilDate(value)).toBe(true));
  it.each(['2026-02-29', '2026-02-30', '2026-13-01', '2026-12-19T01:00:00Z', '2026-1-01', null])('rejects invalid civil date %s', value => expect(isCivilDate(value)).toBe(false));
  it('counts inclusive ranges, overlaps, gaps and rereads separately', () => {
    expect(readingMetrics(100, 40, [{startPage:1,endPage:1},{startPage:5,endPage:10},{startPage:8,endPage:12},{startPage:40,endPage:40},{startPage:5,endPage:10}]))
      .toEqual({position:40,pagesRead:19,uniquePagesRead:10,unreadPages:90});
  });
  it('preserves legacy manual position without inventing read pages', () => {
    expect(readingMetrics(100,40,[])).toEqual({position:40,pagesRead:0,uniquePagesRead:0,unreadPages:100});
  });
  it('clips legacy ranges to actual numbered pages', () => {
    expect(readingMetrics(10,20,[{startPage:0,endPage:20}])).toEqual({position:10,pagesRead:10,uniquePagesRead:10,unreadPages:0});
  });
});
