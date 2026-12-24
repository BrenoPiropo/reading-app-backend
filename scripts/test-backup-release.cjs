const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {Readable}=require('node:stream');
const {keyFrom,encryptStream,decryptFile}=require('./backup-release.cjs');
test('FS52 rejects invalid key and authenticates encrypted backup, including corruption',async()=>{
 assert.throws(()=>keyFrom('short'));
 const key=keyFrom('fa'.repeat(32)),dir=await fs.mkdtemp(path.join(os.tmpdir(),'readingapp-backup-test-'));
 const encrypted=path.join(dir,'b.enc'),out=path.join(dir,'out.sql'),bad=path.join(dir,'bad.enc'),badOut=path.join(dir,'bad.sql');
 try{
  const bytes=Buffer.from('synthetic SQL backup; no actual data');
  await encryptStream(Readable.from([bytes]),encrypted,key);
  assert.equal((await fs.readFile(encrypted)).includes(bytes),false);
  await decryptFile(encrypted,out,key);
  assert.deepEqual(await fs.readFile(out),bytes);
  const contents=await fs.readFile(encrypted);contents[25]^=1;await fs.writeFile(bad,contents);
  await assert.rejects(decryptFile(bad,badOut,key));
 }finally{for(const f of [encrypted,out,bad,badOut])await fs.rm(f,{force:true});await fs.rmdir(dir);}
});
