// Focused high-confidence scan, not a substitute for a full secret-management audit.
const {spawnSync}=require('node:child_process');
const fs=require('node:fs');
const path=require('node:path');
function git(args){const r=spawnSync('git',args,{encoding:'utf8',maxBuffer:32*1024*1024});if(r.status!==0)throw Error('Git scan failed: '+args[0]);return r.stdout;}
const rules=[/-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/,/\bgh[pousr]_[A-Za-z0-9]{30,}\b/,/\bgithub_pat_[A-Za-z0-9_]{40,}\b/,/\bAKIA[A-Z0-9]{16}\b/];
const sensitive=name=>{const base=path.posix.basename(name);return (/^\.env(?:\.|$)/.test(base)&&!/(?:example|sample|template)$/.test(base))||/\.(?:pem|key|p12|jks|keystore|enc|sql)$/i.test(base)&&!/(?:migration|schema)/i.test(name);};
const findings=new Set();
const files=git(['ls-files','-z']).split('\0').filter(Boolean);
for(const f of files){if(sensitive(f))findings.add(f);if(!fs.existsSync(f)||!fs.statSync(f).isFile()||fs.statSync(f).size>2_000_000||f.endsWith('check-secrets.cjs'))continue;const bytes=fs.readFileSync(f);if(bytes.includes(0))continue;if(rules.some(r=>r.test(bytes.toString('utf8'))))findings.add(f);}
if(process.argv.includes('--history')){
 for(const f of git(['log','--all','--format=','--name-only']).split(/\r?\n/).filter(Boolean))if(sensitive(f))findings.add('history: '+f);
 // Scan added/removed lines with Git's ERE and return only commit IDs, never matched values.
 const historyPattern='-----BEGIN (RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}|AKIA[A-Z0-9]{16}';
 const commits=git(['log','--all','--format=%H','-G',historyPattern,'--','.',' :(exclude)scripts/check-secrets.cjs'.trim()]).trim();
 if(commits)for(const id of commits.split(/\r?\n/))findings.add('history candidate commit '+id);
}
if(findings.size){console.error('Review possible secret locations (values withheld):\n'+[...findings].join('\n'));process.exitCode=1;}
else console.log('PASS: focused Git secret scan.');
