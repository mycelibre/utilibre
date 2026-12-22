// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';

const get = path => readFileSync(new URL(path, import.meta.url), 'utf8');
export function buildNotice() {
  const shared = stripTypeScriptTypes(get('../../../portal/src/components/ntfy-maintenance.ts'));
  const app = get('./web.mjs').replace(/^import .*;$/m, '');
  return '\n;(() => {\n' + shared.replace(/^export /gm, '') + '\n' + app + '\n})();\n';
}
if (fileURLToPath(import.meta.url) === process.argv[1]) process.stdout.write(buildNotice());
