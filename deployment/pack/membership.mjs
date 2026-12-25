// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import {closeSync,constants,fstatSync,lstatSync,openSync,readFileSync,readSync,readdirSync} from 'node:fs';
import {join} from 'node:path';

// A retirement requires a reviewed policy revision. Never infer it from disk.
export const wallabagStatus = 'required';
export const wallabagPayload = 'wallabag.sqlite.cms';
export const packMarker = 'Local encrypted snapshot; restore verification is separate.\n';
const base=['forms.dump.cms','forms-files.tar.gz.cms','cryptpad.tar.gz.cms','private-config.tar.gz.cms'];
export function members(status=wallabagStatus) {
  if(status==='decommissioned')return [...base];
  if(status!=='required')throw Error('unknown-pack-policy');
  return [...base,wallabagPayload];
}
function ensure(ok){if(!ok)throw Error('invalid-encrypted-generation')}

// Check the definite-length DER envelope and authenticated-enveloped-data
// content type with bounded memory. Authentication still requires a restore.
export function checkEnvelope(file) {
  const fd=openSync(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
    const info=fstatSync(fd), header=Buffer.alloc(32);
    ensure(info.isFile()&&info.size>256&&info.nlink===1&&info.uid===process.getuid()&&!(info.mode&0o077));
    ensure(readSync(fd,header)===header.length&&header[0]===0x30);
    const length=header[1]-128;
    ensure(length>=2&&length<=6&&header[2]!==0&&header.readUIntBE(2,length)+length+2===info.size);
    ensure(header.subarray(length+2,length+15).toString('hex')==='060b2a864886f70d0109100117');
  }finally{closeSync(fd)}
}

export function checkGeneration(dir,names,standalone=false,finished=true){
  const payloads=standalone?[wallabagPayload]:members();
  const marker=standalone?'Encrypted local SQLite snapshot; restore verification separate.\n':packMarker;
  const same=(actual,expected)=>JSON.stringify([...actual].sort())===JSON.stringify([...expected].sort());
  ensure(same(names,payloads));
  ensure(same(readdirSync(dir),[...payloads,'SHA256SUMS',...(finished?['COMPLETE']:[])]));
  const root=lstatSync(dir);
  for(const name of readdirSync(dir)){
    const st=lstatSync(join(dir,name));
    ensure(st.isFile()&&st.uid===process.getuid()&&st.dev===root.dev&&!(st.mode&0o077)&&st.nlink===1);
    if(payloads.includes(name))checkEnvelope(join(dir,name));
    if(name==='COMPLETE')ensure(st.size===marker.length&&readFileSync(join(dir,name),'utf8')===marker);
  }
}
