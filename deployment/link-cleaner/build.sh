#!/bin/sh
set -eu
source_dir=${1:?Pass the patched URL Parameter Cleaner source directory}
if [ -e "$source_dir/.git" ]; then
  revision=$(git -C "$source_dir" rev-parse HEAD)
else
  # The corresponding-source tarball has the patched files but no Git metadata.
  test -f "$source_dir/docs/records/link-cleaner-2026-12-26.md"
  revision=e3bf8286e1d6dada00099eef2c392df2088e743a
fi
case "$revision" in
  3b114cc94f728f0a6a3bed1e30fb63345abe5df4) ;;
  e3bf8286e1d6dada00099eef2c392df2088e743a)
    (cd "$source_dir" && sha256sum --quiet -c -) <<'HASHES'
ae3b4f5fa60f2716774f41cbae1c5f9ff531fcaa33913e235e8597db34df83f5  index.html
29f34c92301ba81f0e671776c469f612f19829ae5b13de6b19207f21e613ea50  src/core.js
33140b5c9e33d3607511273ceea09e7b0a2695d336d7e7ec30d1208c659dace7  src/app.js
6980e4bfe2fb0a0af63179b0a54f1faddf3dbf25c03ce50b5643ffe91e5ff10a  src/styles.css
35307fc3ff9693bca3c1f18349cd7615b76f4322d7e8d43d3cee2d44bca6c0a4  test/core.test.js
HASHES
    ;;
  *) echo 'Unreviewed Link Cleaner revision' >&2; exit 1 ;;
esac
cd "$source_dir"
npm run check
# Two upstream suites rebuild dist/site. Run each file serially to avoid races.
node --test --test-concurrency=1 --experimental-test-coverage test/*.test.js
npm run build
# The hosted app uses upstream modules, not its downloadable single-file bundle.
# Preserve the existing script-src/style-src self policy without inline grants.
cp index.html dist/site/index.html
cp LICENSE dist/site/LICENSE
if [ "$revision" = e3bf8286e1d6dada00099eef2c392df2088e743a ]; then
  # Version both module requests. A previously cached app.js imports the
  # unversioned core.js and would otherwise keep the old export behavior.
  node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
for (const [file, module] of [['index.html', 'src/styles.css'], ['index.html', 'src/app.js'], ['src/app.js', './core.js']]) {
  const name = 'dist/site/' + file;
  const text = readFileSync(name, 'utf8');
  const from = '"' + module + '"';
  const to = '"' + module + '?utilibre=1.3.2-p2"';
  assert.equal(text.split(from).length, 2);
  const updated = text.replace(from, to);
  assert(!updated.includes(from) && updated.includes(to));
  writeFileSync(name, updated);
}
JS
fi
