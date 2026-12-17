// Publish only committed integration source; never runtime state or unrelated
// edits left in the shared working tree.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, renameSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { publishSourceIndex } from './publish-source-index.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
// Public configuration for the existing relays. Runtime credentials live separately.
const publicSettings = new Set([
  'deployment/addy/relay.env',
  'deployment/community/turn/auction.env',
  'deployment/simplelogin/relay.env',
]);
// Check the committed file mode, even when the working tree has changed.
export function integrationFiles(tree) {
  const files = [];
  for (const record of tree.split('\0').filter(Boolean)) {
    const [mode, file, extra] = record.split('\t');
    if (!file || extra !== undefined) throw Error('Unexpected Git tree record');
    if (!/^(config|deployment|docs|portal|scripts|LICENSES|\.github\/workflows)\//.test(file)
        && !/^(?:[^/]+\.md|LICENSE|REUSE\.toml|package\.json|compose\.yaml|\.env\.example|\.gitignore)$/.test(file)) continue;
    if (!/^100(644|755)$/.test(mode)
        || /(^|\/)(?:secrets|backups|node_modules|dist|private)(\/|$)/.test(file)
        || /\.(?:key|pem)$/i.test(file)
        || (/\.env(?:\.|$)/i.test(file) && !/\.env\.example$/.test(file) && !publicSettings.has(file))) {
      throw Error(`Unsafe source archive path: ${file}`);
    }
    files.push(file);
  }
  for (const required of ['LICENSE', 'REUSE.toml', 'LICENSES/AGPL-3.0-or-later.txt', 'package.json']) {
    if (!files.includes(required)) throw Error(`Missing integration input: ${required}`);
  }
  return files;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const revision = execFileSync('git', ['rev-parse', '--verify', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  const files = integrationFiles(execFileSync('git', [
    'ls-tree', '-r', '-z', '--format=%(objectmode)%x09%(path)', revision,
  ], { cwd: root, encoding: 'utf8' }));
  if (files.length < 100) throw Error('Unexpectedly incomplete integration source list');
  const destination = '/opt/utilibre/toolbox-public/utilibre-integration.tar.gz';
  mkdirSync('/opt/utilibre/toolbox-public', { recursive: true });
  const stage = mkdtempSync('/opt/utilibre/source-update-');
  copyFileSync(destination, `${stage}/previous-utilibre-integration.tar.gz`);
  copyFileSync('/opt/utilibre/toolbox-public/index.html', `${stage}/previous-index.html`);
  execFileSync('git', ['--literal-pathspecs', 'archive', '--format=tar.gz', `--output=${stage}/utilibre-integration.tar.gz`, revision, '--', ...files], {
    cwd: root, stdio: ['ignore', 'inherit', 'inherit'],
  });
  renameSync(`${stage}/utilibre-integration.tar.gz`, destination);
  publishSourceIndex();
  console.log(`Published ${files.length} committed source files at ${revision}; previous archive preserved in ${stage}.`);
}
