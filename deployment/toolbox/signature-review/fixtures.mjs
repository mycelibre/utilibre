// Disposable certificates and minimal local PDF specimens for the engine and page tests.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

assert.ok(process.env.TMPDIR?.startsWith('/var/tmp/codex/') && process.getuid() !== 0);
const dir = fs.mkdtempSync(path.join(process.env.TMPDIR, 'signatures-'));
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
const file = name => path.join(dir, name);
fs.writeFileSync(file('openssl.cnf'), '[req]\ndistinguished_name = dn\n[dn]\n');
const openssl = args => execFileSync('openssl', args, {
  env: { ...process.env, OPENSSL_CONF: file('openssl.cnf') },
  stdio: ['ignore', 'pipe', 'pipe'], timeout: 10000,
});

function identity(name) {
  const key = file(name + '.key');
  const cert = file(name + '.crt');
  openssl(['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
    '-subj', '/CN=Utilibre ' + name, '-addext', 'subjectAltName=IP:127.0.0.1',
    '-keyout', key, '-out', cert]);
  return { key, cert };
}

export const { key, cert } = identity('fixture');
export const unrelated = () => fs.readFileSync(identity('other').cert);
export const der = () => openssl(['x509', '-in', cert, '-outform', 'DER']);
export function expired() {
  const old = identity('historical');
  openssl(['req', '-new', '-key', old.key, '-subj', '/CN=Utilibre historical', '-out', file('req')]);
  openssl(['x509', '-req', '-in', file('req'), '-signkey', old.key,
    '-not_before', '20180101000000Z', '-not_after', '20180102000000Z', '-out', old.cert]);
  return pdf(true, old);
}

// With a prior revision, append a second Widget and signature using PDF incremental updates.
export function pdf(signed, { key: signerKey = key, cert: signerCert = cert, digest = 'sha256', prior = '' } = {}) {
  const marker = '0000000000 0000000000 0000000000';
  const space = '<' + '0'.repeat(8192) + '>';
  const fields = prior ? '[4 0 R 6 0 R]' : '[4 0 R]';
  const widget = prior ? 6 : 4;
  const entries = new Map([
    [1, '<< /Type /Catalog /Pages 2 0 R ' + (signed ? '/AcroForm << /Fields ' + fields + ' /SigFlags 3 >>' : '') + ' >>'],
    [2, '<< /Type /Pages /Count 1 /Kids [3 0 R] >>'],
    [3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << >> ' +
      (signed ? '/Annots ' + fields : '') + ' >>'],
  ]);
  if (prior) entries.delete(2);
  if (signed) {
    entries.set(widget, '<< /Type /Annot /Subtype /Widget /Rect [0 0 0 0] /FT /Sig /T (Fixture' +
      widget + ') /V ' + (widget + 1) + ' 0 R /P 3 0 R >>');
    entries.set(widget + 1, '<< /Type /Sig /Filter /Adobe.PPKLite /SubFilter /adbe.pkcs7.detached /ByteRange [0 ' +
      marker + '] /Contents ' + space + ' >>');
  }
  let result = prior || '%PDF-1.7\n% Review\n';
  let xref = prior ? 'xref\n' : 'xref\n0 1\n0000000000 65535 f \n';
  for (const [id, value] of entries) {
    xref += id + ' 1\n' + String(result.length).padStart(10, '0') + ' 00000 n \n';
    result += id + ' 0 obj\n' + value + '\nendobj\n';
  }
  const start = result.length;
  const prev = prior ? ' /Prev ' + /startxref\n(\d+)\n%%EOF\n$/.exec(prior)[1] : '';
  result += xref + 'trailer\n<< /Size ' + (signed ? widget + 2 : 4) + ' /Root 1 0 R' + prev +
    ' >>\nstartxref\n' + start + '\n%%EOF\n';
  if (!signed) return result;
  const first = result.indexOf(space, prior.length);
  const second = first + space.length;
  const ranges = [first, second, result.length - second].map(n => String(n).padStart(10, '0'));
  assert.ok(first > prior.length && result.indexOf(marker) > prior.length);
  result = result.replace(marker, ranges.join(' '));
  fs.writeFileSync(file('content'), result.slice(0, first) + result.slice(second));
  const signature = openssl(['cms', '-sign', '-binary', '-md', digest, '-nosmimecap',
    '-signer', signerCert, '-inkey', signerKey, '-in', file('content'), '-outform', 'DER']).toString('hex');
  assert.ok(signature.length <= space.length - 2);
  return result.replace(space, '<' + signature.padEnd(space.length - 2, '0') + '>');
}
