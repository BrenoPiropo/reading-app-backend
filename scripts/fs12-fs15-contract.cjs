const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
async function verifySecurity(request, conn, jwtSecret) {
  const suffix = randomUUID(), password = 'TestSecurity123!', nextPassword = 'NewSecurity123!';
  const email = 'a-' + suffix + '@example.test', emailB = 'b-' + suffix + '@example.test';
  const a = await request('/auth/register',201,'POST',{name:' Reader A ',email:' '+email.toUpperCase()+' ',password});
  const b = await request('/auth/register',201,'POST',{name:'Reader B',email:emailB,password});
  const t = a.access_token, tb = b.access_token;
  assert.equal(a.user.email,email); assert.equal(a.user.name,'Reader A');
  const claims = JSON.parse(Buffer.from(t.split('.')[1],'base64url'));
  assert.equal(claims.exp-claims.iat,3600);
  const expired = require('jsonwebtoken').sign({sub:a.user.id,email,version:0},jwtSecret,{expiresIn:-1});
  await request('/auth/profile',401,'GET',undefined,expired);
  const profile = '/users/'+a.user.id;
  await request(profile,403,'PATCH',{name:'Other'},tb);
  await request(profile,400,'PATCH',{authVersion:99},t);
  await request(profile,400,'PATCH',{name:null},t);
  await request(profile,400,'PATCH',{name:'x'.repeat(256)},t);
  await request(profile,403,'PATCH',{password:nextPassword},t);
  await request(profile,403,'PATCH',{password:nextPassword,currentPassword:'Wrong'},t);
  await request(profile,409,'PATCH',{email:emailB,currentPassword:password},t);
  await conn.query("CREATE TRIGGER fs13_fail_password BEFORE UPDATE ON users FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='FS13 forced rollback'");
  try { await request(profile,500,'PATCH',{password:nextPassword,currentPassword:password},t); }
  finally { await conn.query('DROP TRIGGER fs13_fail_password'); }
  const result = await request(profile,200,'PATCH',{password:nextPassword,currentPassword:password},t);
  for (const key of ['password','currentPassword','authVersion']) assert.ok(!(key in result));
  assert.ok(!JSON.stringify(result).includes('$2b$'));
  await request('/auth/profile',401,'GET',undefined,t);
  const login = await request('/auth/login',200,'POST',{email,password:nextPassword});
  const token = login.access_token;
  const [stored] = await conn.query('SELECT password FROM users WHERE id=?',[a.user.id]);
  assert.ok(await require('bcrypt').compare(nextPassword,stored[0].password));
  assert.ok(!JSON.stringify(result).includes(stored[0].password));
  const book = await request('/books',201,'POST',{title:'Security book',author:'Writer',totalPages:100,currentPage:5,status:'finished'},token);
  assert.equal(book.status,'reading');
  assert.ok(!('manualKey' in book));
  await request('/books/'+book.id,400,'PATCH',{status:null},token);
  await request('/books/'+book.id,400,'PATCH',{userId:b.user.id},token);
  await request('/books/'+book.id,400,'PATCH',{totalPages:4},token);
  await request('/books/'+book.id,400,'PATCH',{title:'x'.repeat(256)},token);
  const clubData={name:'Security Club '+suffix,genre:'Literatura',description:'A private reading club',readingPeriod:'MONTHLY',visibility:'PRIVATE'};
  // Force the second insert to fail and verify the first insert rolled back.
  await conn.query("CREATE TRIGGER fs15_fail_leader BEFORE INSERT ON club_members FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='FS15 forced rollback'");
  try { await request('/clubs',500,'POST',clubData,token); }
  finally { await conn.query('DROP TRIGGER fs15_fail_leader'); }
  const [orphans]=await conn.query('SELECT id FROM clubs WHERE name=?',[clubData.name]);assert.equal(orphans.length,0);
  const club=await request('/clubs',201,'POST',clubData,token);
  const route='/clubs/'+club.id;
  assert.match(club.inviteCode,/^[A-F0-9]{12}$/);assert.ok(Date.parse(club.inviteExpiresAt)>Date.now());
  await request(route,404,'GET',undefined,tb);
  await request(route+'/join',404,'POST',undefined,tb);
  const publicClubs=await request('/clubs',200,'GET',undefined,tb);assert.ok(!publicClubs.some(c=>c.id===club.id));
  const rotated=await request(route+'/invite/rotate',201,'POST',undefined,token);
  assert.notEqual(rotated.inviteCode,club.inviteCode);
  await request('/clubs/join-private',404,'POST',{inviteCode:club.inviteCode},tb);
  await conn.query('UPDATE clubs SET invite_expires_at=DATE_SUB(NOW(), INTERVAL 1 DAY) WHERE id=?',[club.id]);
  await request('/clubs/join-private',404,'POST',{inviteCode:rotated.inviteCode},tb);
  const newInvite=await request(route+'/invite/rotate',201,'POST',undefined,token);
  const revoked=await request(route+'/invite',200,'DELETE',undefined,token);
  assert.equal(revoked.inviteCode,null);
  await request('/clubs/join-private',404,'POST',{inviteCode:newInvite.inviteCode},tb);
  const fresh=await request(route+'/invite/rotate',201,'POST',undefined,token);
  const pub=await request(route,200,'PATCH',{visibility:'public'},token);
  assert.ok(!('inviteCode' in pub));
  await request('/clubs/join-private',404,'POST',{inviteCode:fresh.inviteCode},tb);
  const discovered=(await request('/clubs',200,'GET',undefined,tb)).find(c=>c.id===club.id);
  assert.ok(discovered && !('members' in discovered) && !('inviteCode' in discovered));
  const priv=await request(route,200,'PATCH',{visibility:'private'},token);
  assert.notEqual(priv.inviteCode,fresh.inviteCode);
  await request('/clubs/join-private',201,'POST',{inviteCode:priv.inviteCode},tb);
  const member=await request(route,200,'GET',undefined,tb);assert.ok(!('inviteCode' in member));
  await request(route+'/invite/rotate',403,'POST',undefined,tb);
  await request('/auth/logout',204,'POST',undefined,token);
  await request('/auth/profile',401,'GET',undefined,token);
  // 1 successful login above plus four failures = limit; next attempt rejected.
  for(let i=0;i<4;i++)await request('/auth/login',401,'POST',{email,password:'WrongPassword'});
  await request('/auth/login',429,'POST',{email,password:nextPassword});
  console.log('FS12-15 real DB/HTTP: expiration, logout, password/profile, DTOs, visibility/rotation/revocation, rollback and login rate passed.');
}
module.exports={verifySecurity};
