import { insightFields, validContent, validRating, validInsightPage, INSIGHT_MIN, REVIEW_MIN, CONTENT_MAX } from './content-rules';

describe('FS-10 content rules', () => {
  it.each(['','  ','ab',null,123])('rejects invalid insight content %s', value => expect(() => validContent(value,INSIGHT_MIN)).toThrow());
  it('trims valid content and counts Unicode code points', () => {
    expect(validContent('  abc  ',INSIGHT_MIN)).toBe('abc');
    expect(validContent('😀😀😀',INSIGHT_MIN)).toBe('😀😀😀');
    expect(() => validContent('x'.repeat(CONTENT_MAX+1),REVIEW_MIN)).toThrow();
    expect(() => validContent('short',REVIEW_MIN)).toThrow();
  });
  it.each([0,-1,1.5,101,'10'])('rejects invalid page %s', page => expect(()=>validInsightPage(page,100)).toThrow());
  it('allows clearing optional page and supports legacy aliases', () => {
    expect(insightFields({quote:' abc ',pageNumber:4},100)).toEqual({content:'abc',page:4});
    expect(insightFields({page:null},100,{content:'old note',page:10})).toEqual({content:'old note',page:null});
    expect(()=>insightFields({content:'abc',quote:'def'},100)).toThrow();
    expect(()=>insightFields({content:'abc',page:4,pageNumber:5},100)).toThrow();
    expect(()=>insightFields({},100)).toThrow();
  });
  it.each([0,6,4.5,null,'5'])('rejects invalid rating %s', value=>expect(()=>validRating(value)).toThrow());
});
