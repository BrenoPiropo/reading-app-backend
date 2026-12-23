const fs = require('node:fs');
const net = require('node:net');
function check(env, exists = fs.existsSync) {
  const errors = [];
  const stage = env.APP_ENV;
  const require = (ok, message) => { if (!ok) errors.push(message); };
  const domain = raw => {
    try {
      const url = new URL(raw);
      return url.protocol === 'https:' && !url.username && !url.password &&
        !url.hash && !net.isIP(url.hostname) && url.hostname.includes('.') &&
        !/\.(invalid|test|example|localhost|local)$/.test(url.hostname);
    } catch { return false; }
  };
  require(['staging','production'].includes(stage), 'APP_ENV must be staging or production');
  require(env.NODE_ENV === 'production', 'NODE_ENV must be production');
  require(env.DB_NAME === `readingapp_${stage}`, 'DB_NAME must match environment');
  require(!!env.DB_HOST && !['localhost','127.0.0.1','::1','private-db-host'].includes(env.DB_HOST), 'Configure private remote MySQL host');
  require(!!env.DB_USER && env.DB_USER !== 'root', 'Use dedicated non-root DB user');
  require(Number.isInteger(Number(env.DB_PORT)) && Number(env.DB_PORT)>0 && Number(env.DB_PORT)<=65535, 'Invalid DB_PORT');
  require(!!env.DB_TLS_CA && exists(env.DB_TLS_CA), 'MySQL TLS CA file missing');
  for (const key of ['DB_PASSWORD','JWT_SECRET','ACCOUNT_MAIL_WEBHOOK_SECRET']) {
    require((env[key] || '').length >= (key === 'DB_PASSWORD' ? 16 : 32) && !/^(change|replace|development|example)/i.test(env[key] || ''), `${key} absent or weak`);
  }
  require(env.JWT_SECRET !== env.ACCOUNT_MAIL_WEBHOOK_SECRET, 'Use distinct secrets');
  require(!!env.CORS_ORIGINS && env.CORS_ORIGINS.split(',').every(x => domain(x.trim())), 'Configure real HTTPS CORS origins');
  require(domain(env.ACCOUNT_MAIL_WEBHOOK_URL), 'Configure HTTPS mail webhook');
  require(env.DB_MIGRATIONS_RUN === 'false', 'Disable startup migrations');
  require(env.COMMUNITY_ENABLED === 'false', 'Keep public feed disabled');
  require(env.SOCIAL_ENABLED !== 'true' || env.CLUBS_MODERATION_READY === 'true', 'Club moderation gate missing');
  require(['0','1'].includes(env.TRUST_PROXY_HOPS), 'Invalid proxy hop count');
  return errors;
}
module.exports = { check };
if (require.main === module) {
  const errors = check(process.env);
  if (errors.length) { console.error(errors.map(x => `FAIL: ${x}`).join('\n')); process.exitCode = 1; }
  else console.log('PASS: release configuration preflight (no network checks performed).');
}
