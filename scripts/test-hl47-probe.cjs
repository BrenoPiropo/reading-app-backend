const {test}=require('node:test'),assert=require('node:assert/strict');
const {apiBase,probe}=require('./hl47-probe.cjs');
test('only explicit HTTPS API or local disposable URL',()=>{
 assert.equal(apiBase('http://127.0.0.1:3100/api/'),'http://127.0.0.1:3100/api');
 for(const url of ['http://example.test/api','https://u:p@example.test/api','https://example.test/api?token=x','https://example.test/'])assert.throws(()=>apiBase(url));
});
test('readiness and liveness distinguish outage, wrong payload and success',async()=>{
 const base='http://127.0.0.1:3100/api';
 const healthy=await probe(base,{fetcher:async(url,opts)=>{assert.equal(opts.redirect,'error');return new Response(JSON.stringify({status:url.endsWith('ready')?'ready':'ok'}),{status:200});}});
 assert.equal(healthy.ok,true);
 const degraded=await probe(base,{fetcher:async(url)=>url.endsWith('ready')?new Response('{}',{status:503}):new Response('{"status":"ok"}')});assert.equal(degraded.ok,false);assert.equal(degraded.checks[1].status,503);
 const outage=await probe(base,{fetcher:async()=>{throw Error('private message');}});assert.equal(outage.ok,false);assert.ok(outage.checks.every(x=>x.status===0));assert.ok(!JSON.stringify(outage).includes('private message'));
});
