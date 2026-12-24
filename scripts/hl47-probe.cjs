const {performance}=require('node:perf_hooks');
function apiBase(raw){
 const url=new URL(raw);
 if(url.username||url.password||url.search||url.hash||!/^\/api\/?$/.test(url.pathname))throw Error('Use an explicit API base /api without credentials.');
 if(url.protocol!=='https:'&&!(url.protocol==='http:'&&url.hostname==='127.0.0.1'))throw Error('HTTPS required except disposable loopback.');
 return url.href.replace(/\/$/,'');
}
async function probe(raw,{timeout=3000,fetcher=fetch}={}){
 const base=apiBase(raw);
 const checks=await Promise.all([['health','ok'],['ready','ready']].map(async ([name,expected])=>{
  const start=performance.now();let status=0,ok=false;
  try{const response=await fetcher(`${base}/${name}`,{redirect:'error',signal:AbortSignal.timeout(timeout),headers:{Accept:'application/json'}});status=response.status;if(response.ok){const body=await response.json();ok=body?.status===expected;}}catch{/* no sensitive URLs or response bodies in report */}
  return {name,status,ok,elapsedMs:Math.round(performance.now()-start)};
 }));
 return {ok:checks.every(c=>c.ok),checks};
}
module.exports={apiBase,probe};
if(require.main===module){
 probe(process.env.LETHE_PROBE_API_URL).then(result=>{console.log(JSON.stringify(result));if(!result.ok)process.exitCode=1;}).catch(()=>{console.error('Invalid probe configuration');process.exitCode=1;});
}
