// Run with the candidate's Node, from its application directory, without a network.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { networkInterfaces } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';

assert.deepEqual(Object.keys(networkInterfaces()), ['lo']);
const root = process.cwd();
const app = createRequire(join(root, 'package.json'));
const json = file => JSON.parse(readFileSync(file, 'utf8'));
const digest = file => createHash('sha256').update(readFileSync(file)).digest('hex');
assert.equal(json('package.json').name, 'gathio');
const versions = {};
function dependency(parent, name, version) {
  // Resolve the package actually used by the parent, including nested pnpm links.
  let dir = dirname(parent.resolve(name));
  for (;;) {
    assert(dir.startsWith(join(root, 'node_modules') + '/'), 'Unexpected resolution for ' + name);
    const file = join(dir, 'package.json');
    let meta;
    try {
      meta = json(file);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    if (meta?.name === name) {
      assert.equal(meta.version, version, name);
      versions[name] = version;
      return { dir, require: createRequire(file) };
    }
    dir = dirname(dir);
  }
}

const hbs = dependency(app, 'express-handlebars', '9.0.4');
dependency(hbs.require, 'glob', '14.0.6');
const i18n = dependency(app, 'i18next', '26.3.4');
dependency(app, 'multer', '2.5.0');
dependency(dependency(app, 'axios', '1.20.0').require, 'follow-redirects', '1.16.2');
dependency(dependency(app, 'express', '4.22.3').require, 'body-parser', '1.20.9');
dependency(dependency(app, 'wait-on', '7.2.0').require, 'joi', '17.13.9');
const localParser = createRequire(app.resolve('ical/ical.js'));
assert.throws(() => localParser.resolve('request'), { code: 'MODULE_NOT_FOUND' });
assert.equal(typeof app('ical/ical.js').parseICS, 'function');

const direct = process.argv.includes('--direct-20261221');
const mongoose = dependency(app, 'mongoose', direct ? '6.13.14' : '6.13.13');
if (direct) {
  // Exercise the guard from the exact entry point without opening sockets.
  const source = readFileSync('dist/start.js', 'utf8');
  assert.equal(digest('dist/start.js'), '0375bde30964309c69f138e6d253ee98bf824584fc2c649d9b7fa7d356476480');
  const start = source.slice(source.indexOf('const database ='), source.indexOf('mongoose.Promise'));
  let calls = 0;
  function check(mongodb_url) {
    vm.runInNewContext(start, {
      config: { database: { mongodb_url } },
      mongoose: { connect(value, options) {
        assert.equal(value, mongodb_url);
        assert.equal(options.directConnection, true);
        calls++;
      } },
    }, { timeout: 500 });
  }
  for (const host of ['mongo', 'ferretdb', '127.0.0.1']) check('mongodb://gathio:fixture@' + host + ':27017/gathio');
  for (const url of [undefined, 'mongodb+srv://example.invalid/gathio', 'mongodb://gathio:fixture@example.invalid:27017/gathio',
    'mongodb://gathio:fixture@mongo:27017/gathio?replicaSet=other','mongodb://gathio:fixture@mongo:27017,ferretdb:27017/gathio']) {
    assert.throws(() => check(url), /configured internal database/);
  }
  assert.equal(calls, 3);
}
const driver = dependency(mongoose.require, 'mongodb', '4.17.2');
// Preserve the existing backport byte for byte. This is not a new advisory decision.
const expected = {
  'lib/connection_string.js': 'dd1a042bcc0349de9ddf3079ca847435b0cee080503204798faf7c5c3e2feae7',
  'lib/connection_string.js.map': '0844415cf588328da14da46d72adda2621ba469573cede60b4ad0337630aa9e4',
  'src/connection_string.ts': 'fc6588fc7bd079e9dfdaec6620b57f7e8072fa0ac8439d65aebe4b6f46395d1e',
  'lib/sdam/srv_polling.js': '976a137ffb2f45b4943b1b3fa6cecac5e0ecf6a37069b15321f337af0cb0ff6a',
  'lib/sdam/srv_polling.js.map': 'b74328220c362cffda8bd0b0b99ff6337d21e2b45db0469bcce48d5d0ee93c9e',
  'src/sdam/srv_polling.ts': 'd38c9e81f1afe83c34facf12541331aeb37a0db050e9e00ac5c1b16bc74d3396',
  'lib/utils.js': '8cd29e4bce0a1d4c04f0a35e3176b9e155b087948e5df9db200f58aac07a0df2',
  'lib/utils.js.map': '590f78419633660de4c687918337a512ff583bc0dafa492f8f9f8c9a785dbcfe',
  'src/utils.ts': 'f1acc8b52b6708353e2e7f4d3863fb29d194a9b9ae54c981dfd68f5da12f3cd3',
};
for (const [file, hash] of Object.entries(expected)) assert.equal(digest(join(driver.dir, file)), hash, file);
// The signed mongodb 4.17.2 archive with the nine approved replacements above.
// Reject additions, omissions and links as well as drift outside the patched files.
const files = [];
function driverFiles(directory = '') {
  for (const entry of readdirSync(join(driver.dir, directory), { withFileTypes: true })) {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) driverFiles(file);
    else {
      assert.ok(entry.isFile(), 'Unexpected MongoDB package entry');
      files.push(file);
    }
  }
}
driverFiles();
assert.equal(files.length, 315, 'MongoDB driver package file count');
const tree = createHash('sha256');
for (const file of files.sort()) tree.update(digest(join(driver.dir, file)) + '  ' + file + '\n');
const driverTreeSha256 = tree.digest('hex');
assert.equal(driverTreeSha256, 'e071e5eb866a55e63675a0693827c94dd3952087d0ab1367905ac6700535dbeb');
assert.equal(typeof mongoose.require('mongodb').MongoClient, 'function');

const languages = ['en', 'de', 'ja', 'nn'];
const entries = { cjs: app('i18next') };
for (const path of ['dist/esm/i18next.js', 'index.js']) {
  entries[path] = (await import(pathToFileURL(join(i18n.dir, path)))).default;
}
for (const path of ['i18next.js', 'i18next.min.js', 'dist/umd/i18next.js', 'dist/umd/i18next.min.js']) {
  const context = vm.createContext({ console, setTimeout, clearTimeout });
  vm.runInContext(readFileSync(join(i18n.dir, path), 'utf8'), context, { timeout: 5000 });
  entries[path] = context.i18next;
}
for (const [name, api] of Object.entries(entries)) {
  const i = api.createInstance();
  await i.use(app('i18next-fs-backend')).use(app('i18next-http-middleware').LanguageDetector)
    .init({ lng: 'en', preload: languages, fallbackLng: 'en', supportedLngs: languages,
      backend: { loadPath: resolve('locales/{{lng}}.json') }, interpolation: { escapeValue: false } });
  for (const language of languages) {
    await i.changeLanguage(language);
    const label = json('locales/' + language + '.json')['common.close'];
    assert.equal(typeof label, 'string');
    assert.equal(i.t('common.close'), label, name + ' ' + language);
  }
  i.addResourceBundle('en', 'fixture', { calendar: { title: 'Friday', time: 'Morning' } }, true, true);
  i.addResourceBundle('en', 'fixture', { calendar: { title: 'Saturday', room: 'Library' } }, true, true);
  for (const [key, value] of Object.entries({ title: 'Saturday', time: 'Morning', room: 'Library' })) {
    assert.equal(i.getResource('en', 'fixture', 'calendar.' + key), value);
  }
}
console.log(JSON.stringify({ versions, driverFilesMatched: Object.keys(expected).length,
  driverPackageFiles: files.length, driverTreeSha256,
  requestResolvable: false, languages, entries: Object.keys(entries), ordinaryNestedMerge: true }));
