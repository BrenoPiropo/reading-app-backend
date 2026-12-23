// Conservative v1 compatibility gate. Additions allowed; removal or narrowing requires explicit version review.
const {isDeepStrictEqual:equal}=require('node:util');
function compare(oldDoc,newDoc){
 const problems=[];
 const add=(location,message)=>problems.push(`${location}: ${message}`);
 function schema(old,next,at){
  if(!next){add(at,'schema removed');return;}
  for(const field of ['$ref','type','format','nullable','enum','minimum','maximum','minLength','maxLength','pattern','additionalProperties','oneOf','anyOf','allOf']){
   if(!equal(old[field],next[field]))add(at,`${field} changed`);
  }
  for(const r of next.required??[])if(!(old.required??[]).includes(r))add(at,`new required field ${r}`);
  for(const r of old.required??[])if(!(next.required??[]).includes(r))add(at,`required field changed ${r}`);
  for(const [key,value] of Object.entries(old.properties??{}))schema(value,next.properties?.[key],`${at}.${key}`);
  if(old.items)schema(old.items,next.items,`${at}[]`);
 }
 function content(old,next,at){for(const [type,value] of Object.entries(old??{})){const replacement=next?.[type];if(!replacement)add(at,`content removed ${type}`);else if(value.schema)schema(value.schema,replacement.schema,`${at}/${type}`);}}
 for(const [path,methods] of Object.entries(oldDoc.paths??{}))for(const [method,op] of Object.entries(methods)){
  if(!['get','post','put','patch','delete','head','options','trace'].includes(method))continue;
  const at=`${method.toUpperCase()} ${path}`,next=newDoc.paths?.[path]?.[method];if(!next){add(at,'operation removed');continue;}
  if(!equal(op.security,next.security))add(at,'security changed');
  const parameters=next.parameters??[],key=p=>`${p.in}:${p.name}`;
  for(const p of op.parameters??[]){const n=parameters.find(k=>key(k)===key(p));if(!n)add(at,`parameter removed ${key(p)}`);else{if(p.required!==n.required)add(at,`required status changed ${key(p)}`);if(p.schema)schema(p.schema,n.schema,`${at}/${key(p)}`);}}
  for(const p of parameters)if(p.required&&!(op.parameters??[]).some(q=>key(q)===key(p)))add(at,`new required parameter ${key(p)}`);
  if(op.requestBody){if(!next.requestBody)add(at,'request body removed');else{if(op.requestBody.required!==next.requestBody.required)add(at,'body requirement changed');content(op.requestBody.content,next.requestBody.content,at);}}
  else if(next.requestBody?.required)add(at,'new required body');
  for(const [code,response] of Object.entries(op.responses??{})){const n=next.responses?.[code];if(!n)add(at,`response ${code} removed`);else content(response.content,n.content,`${at}/${code}`);}
 }
 for(const [name,value] of Object.entries(oldDoc.components?.schemas??{}))schema(value,newDoc.components?.schemas?.[name],`schema ${name}`);
 return problems;
}
module.exports={compare};
if(require.main===module){
 const {execFileSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path');
 const cwd=path.resolve(__dirname,'..');
 const baseline=JSON.parse(execFileSync('git',['show','650fbbfa5b44f7cc9154a84d8cfac61d3172e22d:docs/openapi.json'],{cwd,encoding:'utf8',maxBuffer:2000000}));
 const current=JSON.parse(fs.readFileSync(path.join(cwd,'docs/openapi.json'),'utf8'));
 const problems=compare(baseline,current);
 if(problems.length){console.error(problems.join('\n'));process.exitCode=1;}else console.log(`HL54: retained ${Object.keys(baseline.paths).length} v1 paths and ${Object.keys(baseline.components.schemas).length} documented schemas.`);
}
