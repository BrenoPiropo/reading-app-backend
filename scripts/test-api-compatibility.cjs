const {test}=require('node:test'),assert=require('node:assert/strict'),{compare}=require('./api-compatibility.cjs');
const old={paths:{'/api/books':{post:{security:[{bearer:[]}],responses:{201:{content:{'application/json':{schema:{$ref:'#/components/schemas/Book'}}}}}}}},components:{schemas:{Book:{type:'object',required:['id'],properties:{id:{type:'integer'},name:{type:'string'}}}}}};
test('optional additions preserve v1',()=>{const next=structuredClone(old);next.components.schemas.Book.properties.extra={type:'string'};assert.deepEqual(compare(old,next),[]);});
test('removed endpoints, required fields, type and security changes fail',()=>{
 const next=structuredClone(old);next.paths['/api/books'].post.security=[];next.components.schemas.Book.required.push('name');next.components.schemas.Book.properties.id.type='string';assert.equal(compare(old,next).length,3);
 delete next.paths['/api/books'];assert.ok(compare(old,next).some(x=>x.includes('operation removed')));
});
