// Local secret/config generation; never print values or overwrite an existing deployment.
import {mkdirSync,writeFileSync,existsSync,chownSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
process.umask(0o077);
const root='/opt/utilibre/records';
mkdirSync(root,{recursive:true});
mkdirSync(root+'/private',{recursive:true});
mkdirSync(root+'/backups',{recursive:true});
for(const [name,uid] of [['grist',1000],['candlr',1000],['bookplate',1000],['postgresql',70]]) {
  const path=root+'/data/'+name; mkdirSync(path,{recursive:true}); chownSync(path,uid,uid);
}
const key=()=>randomBytes(32).toString('hex');
function save(name,values) {
  const path=root+'/private/'+name+'.env';
  if(existsSync(path))throw Error('Refusing to replace existing '+name+' configuration');
  writeFileSync(path,Object.entries(values).map(([k,v])=>k+'='+v).join('\n')+'\n',{flag:'wx',mode:0o600});
}
const db=key();
save('database',{POSTGRES_USER:'bookplate',POSTGRES_DB:'bookplate',POSTGRES_PASSWORD:db,POSTGRES_INITDB_ARGS:'--auth-host=scram-sha-256'});
save('bookplate',{
 DATABASE_URL:'postgres://bookplate:'+db+'@172.29.158.14:5432/bookplate',
 AUTH_SECRET:key(),PUBLIC_URL:'https://bookplate.utilibre.org',REGISTRATION:'closed',
 SIGNUP_BOT_CHECK:'false',STORAGE:'local',UPLOADS_DIR:'/data/uploads',
 LIMIT_BOOKS:'1000',LIMIT_WORDS:'5000',LIMIT_STORAGE_MB:'100',LIMIT_UPLOAD_MB:'5',LIMIT_IMPORT_MB:'25',
 LOG_LEVEL:'error',NEWSLETTER:'false',NEXT_TELEMETRY_DISABLED:'1',
 PRIVACY_URL:'https://utilibre.org/en/privacy',TERMS_URL:'https://utilibre.org/en/acceptable-use',
 SMTP_HOST:'',SMTP_PORT:'26',SMTP_SECURE:'false',SMTP_FROM:'no-reply@utilibre.org',
 SMTP_REPLY_TO:'admin@utilibre.org',EMAIL_LIMIT_PER_DAY:'50',CONTACT_EMAIL:'admin@utilibre.org',
 NODE_USE_ENV_PROXY:'1',HTTP_PROXY:'http://172.29.158.20:3128',HTTPS_PROXY:'http://172.29.158.20:3128',
 NO_PROXY:'127.0.0.1,localhost,172.29.158.14'
});
console.log('Private configuration generated; no credentials printed.');
