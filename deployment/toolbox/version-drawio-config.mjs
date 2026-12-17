// Version the native deployment configuration and its loader. Cloudflare caches
// stable .js URLs for four hours; replacing their bytes alone delays fixes.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const root = process.argv[2];
if (!root) throw new Error('Supply the extracted draw.io web directory');
const config = readFileSync(join(root, 'js/PreConfig.js'), 'utf8');
const bootstrap = readFileSync(join(root, 'js/bootstrap.js'), 'utf8');
// Upstream loader changes must also change its URL when our settings stay equal.
const revision = createHash('sha256').update(config).update('\0').update(bootstrap).digest('hex').slice(0, 16);
const configName = `PreConfig.utilibre-${revision}.js`;
const bootstrapName = `bootstrap.utilibre-${revision}.js`;
const html = readFileSync(join(root, 'index.html'), 'utf8');
// A metadata-only refresh may replay this adapter on an already versioned
// installation, but only if both loader inputs still have the same digest.
if (!bootstrap.includes('js/PreConfig.js') || !(html.includes('js/bootstrap.js') || html.includes(`js/${bootstrapName}`))) {
  throw new Error('Upstream loader changed; review before publishing');
}
// Language and editor state live in the URL. Both languages load one HTML
// document. Never copy a document identifier or query into the canonical.
const upstream = '<link rel="canonical" href="https://app.diagrams.net">';
const canonical = '<link rel="canonical" href="https://draw.utilibre.org/">';
const links = html.match(/<link\b[^>]*\bcanonical\b[^>]*>/gi) ?? [];
if (links.length !== 1 || ![upstream, canonical].includes(links[0])) {
  throw new Error('Draw.io canonical changed; review before publishing');
}
const spinner = '<img src="images/spin.gif"/>';
const accessibleSpinner = '<img src="images/spin.gif" alt="" aria-hidden="true"/>';
// 32.6.10 replaces the old unlabelled GIF with a locally embedded, labelled SVG.
if (!html.includes(spinner) && !html.includes(accessibleSpinner) && !html.includes('<svg class="geSplashLogo" viewBox="0 0 161.6 161.6" role="img" aria-label="draw.io">')) throw new Error('Draw.io loading image changed; review alternative');
writeFileSync(join(root, 'js', configName), config);
writeFileSync(join(root, 'js', bootstrapName), bootstrap.replaceAll('js/PreConfig.js', `js/${configName}`));
writeFileSync(join(root, 'index.html'), html.replaceAll('js/bootstrap.js', `js/${bootstrapName}`)
  .replace(upstream, canonical).replace(spinner, accessibleSpinner));
