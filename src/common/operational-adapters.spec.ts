import {startTrace,finishTrace,flushTraces} from './otlp';
import {sendOperationalEmail} from './operational-email';
describe('external operational adapters',()=>{
 const original={...process.env};afterEach(()=>{process.env={...original};jest.restoreAllMocks();});
 it('exports an allowlisted OTLP trace to HTTPS',async()=>{
  Object.assign(process.env,{OBSERVABILITY_OTLP_URL:'https://collector.example/v1/traces',OBSERVABILITY_TRACE_SAMPLE_RATE:'1',OBSERVABILITY_OTLP_TOKEN:'fixture'});
  const trace=startTrace();finishTrace(trace,'GET','/api/books/:id',503);
  const transport=jest.fn().mockResolvedValue({ok:true});await flushTraces(transport as typeof fetch);
  const [url,opts]=transport.mock.calls[0];const json=JSON.parse(opts.body);const span=json.resourceSpans[0].scopeSpans[0].spans[0];expect(url).toBe('https://collector.example/v1/traces');expect(opts.redirect).toBe('error');expect(span.traceId).toMatch(/^[0-9a-f]{32}$/);expect(span.status.code).toBe(2);expect(span.name).toBe('GET /api/books/:id');expect(opts.body).not.toContain('fixture');
 });
 it('does not email when disabled and throttles repeated alerts',async()=>{
  const transport=jest.fn().mockResolvedValue({ok:true});Object.assign(process.env,{OBSERVABILITY_EMAIL_ENABLED:'false',OBSERVABILITY_EMAIL_KEY:'test',OBSERVABILITY_EMAIL_FROM:'ops@example.com',OBSERVABILITY_EMAIL_TO:'admin@example.com'});
  expect(await sendOperationalEmail(['DB_UNAVAILABLE'],transport as typeof fetch)).toBe(false);expect(transport).not.toHaveBeenCalled();
  process.env.OBSERVABILITY_EMAIL_ENABLED='true';const now=Date.now();
  expect(await sendOperationalEmail(['DB_UNAVAILABLE'],transport as typeof fetch,now)).toBe(true);
  expect(await sendOperationalEmail(['DB_UNAVAILABLE'],transport as typeof fetch,now+10000)).toBe(false);
  expect(transport.mock.calls[0][0]).toBe('https://api.resend.com/emails');expect(JSON.parse(transport.mock.calls[0][1].body).to).toEqual(['admin@example.com']);
 });
});
