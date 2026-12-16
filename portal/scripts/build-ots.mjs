// Adapt the official browser site, without its analytics, URL-driven actions,
// external assets or automatic calendar/explorer lookups. Lines are 1-based
// and are valid only for the exact upstream index.js below.
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { URL } from 'node:url';
import { gunzipSync } from 'node:zlib';

const source = new URL('../ots-assets/', import.meta.url);
const output = new URL('../public/vendor/ots/', import.meta.url);
await mkdir(output, { recursive: true });
const inputs = JSON.parse(await readFile(new URL('inputs.json', source), 'utf8'));
for (const [file, hash] of Object.entries(inputs.files)) {
  const data = gunzipSync(await readFile(new URL(file + '.gz', source)));
  if (createHash('sha256').update(data).digest('hex') !== hash) throw new Error('Unreviewed OTS input ' + file);
  if (file !== 'index.js') {
    await writeFile(new URL(file, output), data);
    continue;
  }

  const lines = data.toString('utf8').split('\n');
  const section = (start, end) => lines.slice(start - 1, end).join('\n');
  const client = [
    section(1, 19),
    '  OpenTimestamps.stamp(detached, { calendars, m: 1 }).then(() => {',
    '    if (!detached.timestamp.allAttestations().size) throw new Error();',
    section(22, 25),
    '    done(t("Save the pending proof. Update it later.", "Guardá la prueba pendiente y actualizala más tarde."));',
    '  }).catch(calendarError);',
    '}',
    section(149, 238).replace('previous.remove(item)', 'previous.splice(previous.indexOf(item), 1)'),
    section(239, 279).replace('reader.onload =', 'reader.onerror = readError; reader.onload ='),
    section(281, 281), section(283, 287), 'Hashes.get("SHA256");',
    section(291, 307), section(319, 323),
    '  progressStart: contact, callback: afterRead',
    '};',
    section(350, 383).replace('res[0] ===', 'res[0].toLowerCase() ==='),
    'reader.onerror = readError;',
    section(384, 388),
    'try { validateReceipt(); self.show(); afterRead(); } catch { readError(); }',
    section(390, 404),
    '$(this.tagId+" .hash").text("SHA256: " + this.getHash());',
    '},',
    section(423, 430), section(450, 462),
    'if (!startRead(f, true)) return;',
    section(463, 563).replace('Proof.show();', '')
      .replace('function stamped_holder_upload(f){', 'function stamped_holder_upload(f){ if (!startRead(f, false)) return;'),
    '})();',
    section(883, 898), section(907, 913), section(939, 954),
    await readFile(new URL('integration.js', source), 'utf8'),
  ].join('\n');
  await writeFile(new URL('index.js', output), client);
}
for (const font of ['newsreader', 'atkinson-hyperlegible-next']) {
  await copyFile(new URL('../node_modules/@fontsource-variable/' + font + '/files/' + font + '-latin-wght-normal.woff2', import.meta.url),
    new URL(font + '.woff2', output));
}
