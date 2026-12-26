// Run before enabling the gateway. Native account creation only; no public signup.
import {writeFileSync,existsSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
process.umask(0o077);
const dir='/opt/utilibre/records/private';
const ownerPath=dir+'/bookplate-owner.json';
if(!existsSync(ownerPath)) {
 const owner={name:'Utilibre administrator',email:'admin@utilibre.org',password:randomBytes(36).toString('base64url')};
 // Persist before the request so a transport interruption cannot lose the password.
 writeFileSync(ownerPath,JSON.stringify(owner),{flag:'wx',mode:0o600});
 const result=await fetch('http://172.29.158.13:3000/api/auth/sign-up/email',{
  method:'POST',headers:{'Content-Type':'application/json','Origin':'https://bookplate.utilibre.org','X-Forwarded-Host':'bookplate.utilibre.org','X-Forwarded-Proto':'https'},body:JSON.stringify(owner)
 });
 if(!result.ok)throw Error('Bookplate owner creation failed: HTTP '+result.status+'; private credentials retained for recovery');
}
console.log('Owner bootstrap completed; credentials remain in root-only private storage.');
