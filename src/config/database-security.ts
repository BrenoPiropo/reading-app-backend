import {readFileSync} from 'node:fs';
/** MySQL authentication must not fetch untrusted RSA keys across a network. */
export function databaseSecurity(host:string,stage?:string,caPath?:string){
 if(caPath)return {ssl:{ca:readFileSync(caPath),rejectUnauthorized:true,verifyIdentity:true}};
 if((!stage||stage==='development')&&['127.0.0.1','localhost','::1'].includes(host))return {extra:{allowPublicKeyRetrieval:true}};
 if(['staging','production'].includes(stage??'')&&!['127.0.0.1','localhost','::1'].includes(host))throw new Error('Configure DB_TLS_CA para conexao MySQL remota.');
 return {};
}
