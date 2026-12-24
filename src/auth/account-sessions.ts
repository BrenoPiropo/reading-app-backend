import { createHash, randomBytes, randomUUID } from 'crypto';
import { Injectable, UnauthorizedException, ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { User } from '../users/entities/user.entity';
export const digest=(token:string)=>createHash('sha256').update(token).digest('hex');
export const newCredential=()=>randomBytes(32).toString('hex');
export const credentialValid=(token:string)=>/^[a-f0-9]{64}$/.test(token);
@Injectable()
export class AccountSessions {
 constructor(private readonly db:DataSource,private readonly jwt:JwtService){}
 private response(user:User,id:string,refresh:string){
  return {user:{id:user.id,name:user.name,email:user.email},access_token:this.jwt.sign({sub:user.id,email:user.email,version:user.authVersion??0,sid:id}),refresh_token:refresh};
 }
 async issue(user:User){
  const id=randomUUID(),refresh=newCredential();
  await this.db.transaction(async m=>{
   const [current]=await m.query('SELECT auth_version version FROM users WHERE id=? FOR UPDATE',[user.id]);
   if(!current||Number(current.version)!==(user.authVersion??0))throw new UnauthorizedException();
   await m.query('INSERT INTO auth_sessions(id,user_id,auth_version,expires_at) VALUES(?,?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 30 DAY))',[id,user.id,user.authVersion??0]);
   await m.query('INSERT INTO refresh_credentials(hash,session_id) VALUES(?,?)',[digest(refresh),id]);
  });
  return this.response(user,id,refresh);
 }
 async active(user:User,id:string){
  const [row]=await this.db.query('SELECT id FROM auth_sessions WHERE id=? AND user_id=? AND auth_version=? AND revoked_at IS NULL AND expires_at>UTC_TIMESTAMP()',[id,user.id,user.authVersion??0]);return !!row;
 }
 async rotate(token:string){
  if(!credentialValid(token))throw new UnauthorizedException();
  const hash=digest(token),next=newCredential();
  const result=await this.db.transaction(async m=>{
   const [lookup]=await m.query('SELECT s.user_id userId FROM refresh_credentials c JOIN auth_sessions s ON s.id=c.session_id WHERE c.hash=?',[hash]);
   if(!lookup)return null;
   const user=await m.getRepository(User).findOne({where:{id:lookup.userId},lock:{mode:'pessimistic_write'}});
   if(!user)return null;
   const [row]=await m.query('SELECT s.id,s.auth_version version,s.revoked_at revoked,c.used_at used,(s.expires_at>UTC_TIMESTAMP()) valid FROM refresh_credentials c JOIN auth_sessions s ON s.id=c.session_id WHERE c.hash=? FOR UPDATE',[hash]);
   if(!row||row.revoked||Number(row.valid)!==1||Number(row.version)!==(user.authVersion??0))return null;
   if(row.used){await m.query('UPDATE auth_sessions SET revoked_at=UTC_TIMESTAMP() WHERE id=?',[row.id]);return null;}
   await m.query('UPDATE refresh_credentials SET used_at=UTC_TIMESTAMP() WHERE hash=?',[hash]);
   await m.query('INSERT INTO refresh_credentials(hash,session_id) VALUES(?,?)',[digest(next),row.id]);
   return this.response(user,row.id,next);
  });
  if(!result)throw new UnauthorizedException();return result;
 }
 async revoke(user:User,id:string){await this.db.query('UPDATE auth_sessions SET revoked_at=UTC_TIMESTAMP() WHERE id=? AND user_id=?',[id,user.id]);}
 async revokeCredential(token:string){
  if(!credentialValid(token))return;
  await this.db.query('UPDATE auth_sessions s JOIN refresh_credentials c ON c.session_id=s.id SET s.revoked_at=UTC_TIMESTAMP() WHERE c.hash=?',[digest(token)]);
 }
 async request(email:string,purpose:'reset'|'verify'){
  // Provider adapter is intentionally explicit; never return or log the token.
  const url=process.env.ACCOUNT_MAIL_WEBHOOK_URL,secret=process.env.ACCOUNT_MAIL_WEBHOOK_SECRET;
  if(!mailEndpoint(url)||!secret||secret.length<32)throw new ServiceUnavailableException('Servico de e-mail indisponivel.');
  const token=newCredential();
  const recipient=await this.db.transaction(async m=>{
   const user=await m.getRepository(User).findOne({where:{email},lock:{mode:'pessimistic_write'}});
   if(!user||(purpose==='verify'&&user.emailVerifiedAt))return null;
   const [recent]=await m.query('SELECT hash FROM account_tokens WHERE user_id=? AND purpose=? AND expires_at>DATE_ADD(UTC_TIMESTAMP(),INTERVAL 29 MINUTE)',[user.id,purpose]);
   if(recent)return null;
   await m.query('DELETE FROM account_tokens WHERE user_id=? AND purpose=?',[user.id,purpose]);
   await m.query('INSERT INTO account_tokens(hash,user_id,purpose,email,auth_version,expires_at) VALUES(?,?,?,?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 30 MINUTE))',[digest(token),user.id,purpose,user.email,user.authVersion??0]);
   return user.email;
  });
  if(recipient){
   try{const r=await fetch(url!,{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},body:JSON.stringify({email:recipient,purpose,token,expiresInMinutes:30}),signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error();}
   catch{ /* A failed delivery must not block a retry; never delete a newer token. */
    try{await this.db.query('DELETE FROM account_tokens WHERE hash=? AND purpose=?',[digest(token),purpose]);}catch{console.warn('Account mail cleanup failed');}
    console.warn('Account mail delivery failed');
   }
  }
 }
 async consume(token:string,purpose:'reset'|'verify',password?:string){
  if(!credentialValid(token))throw new UnauthorizedException('Codigo invalido ou expirado.');
  const hash=digest(token),newPassword=purpose==='reset'?await bcrypt.hash(password!,12):null;
  const ok=await this.db.transaction(async m=>{
   const [lookup]=await m.query('SELECT user_id userId FROM account_tokens WHERE hash=?',[hash]);if(!lookup)return false;
   const user=await m.getRepository(User).findOne({where:{id:lookup.userId},lock:{mode:'pessimistic_write'}});if(!user)return false;
   const [row]=await m.query('SELECT purpose,email,auth_version version,(expires_at>UTC_TIMESTAMP()) valid FROM account_tokens WHERE hash=? FOR UPDATE',[hash]);
   if(!row||row.purpose!==purpose||Number(row.valid)!==1||row.email!==user.email||Number(row.version)!==(user.authVersion??0))return false;
   await m.query('DELETE FROM account_tokens WHERE hash=?',[hash]);
   if(newPassword){await m.query('UPDATE users SET password=?,auth_version=auth_version+1 WHERE id=?',[newPassword,user.id]);await m.query('UPDATE auth_sessions SET revoked_at=UTC_TIMESTAMP() WHERE user_id=?',[user.id]);}
   else await m.query('UPDATE users SET email_verified_at=UTC_TIMESTAMP() WHERE id=?',[user.id]);
   return true;
  });
  if(!ok)throw new UnauthorizedException('Codigo invalido ou expirado.');
 }
}
export function mailEndpoint(raw:unknown):boolean{
 if(typeof raw!=='string')return false;
 try{const url=new URL(raw);return url.protocol==='https:'&&!!url.hostname&&!url.username&&!url.password&&!url.hash;}catch{return false;}
}
