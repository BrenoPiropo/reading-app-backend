const {test}=require('node:test');
const assert=require('node:assert/strict');
const {check}=require('./preflight-release.cjs');
const {connection}=require('./backup-release.cjs');
test('remote backup requires a CA and verifies hostname',()=>{
 const config={DB_HOST:'db.internal',DB_PORT:'3306',DB_USER:'backup',DB_PASSWORD:'synthetic'};
 assert.throws(()=>connection(config),/DB_TLS_CA/);
 const result=connection({...config,DB_TLS_CA:'/private/ca.pem'});
 assert.ok(result.args.includes('--ssl-mode=VERIFY_IDENTITY'));
 assert.ok(!result.args.some(arg=>arg.includes(config.DB_PASSWORD)));
});
test('empty configuration is rejected',()=>assert.ok(check({}).length>8));
test('synthetic valid configuration passes without contacting providers',()=>{
 const env={APP_ENV:'staging',NODE_ENV:'production',DB_NAME:'readingapp_staging',DB_HOST:'db.internal',DB_USER:'lethe',DB_PORT:'3306',DB_TLS_CA:'synthetic-ca',DB_PASSWORD:'a'.repeat(20),JWT_SECRET:'b'.repeat(32),ACCOUNT_MAIL_WEBHOOK_SECRET:'c'.repeat(32),CORS_ORIGINS:'https://staging.example.com',ACCOUNT_MAIL_WEBHOOK_URL:'https://mail.example.com/send',DB_MIGRATIONS_RUN:'false',COMMUNITY_ENABLED:'false',TRUST_PROXY_HOPS:'1'};
 assert.deepEqual(check(env,()=>true),[]);
 assert.ok(check({...env,DB_NAME:'readingapp_production',COMMUNITY_ENABLED:'true',CORS_ORIGINS:'https://localhost'},()=>true).length>=3);
});
