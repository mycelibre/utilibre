import assert from 'node:assert/strict';
const { build, version } = await import(process.env.DEGOOG_ESBUILD_ENTRYPOINT || 'esbuild');
import DOMPurify from 'dompurify';

assert.equal(version, '0.28.1');
assert.equal(DOMPurify.version, '3.5.0');
await build({
  entryPoints: [
    { in: 'src/client/app.ts', out: 'app' },
    { in: 'src/client/modules/settings/settings.tsx', out: 'settings-page' },
  ],
  bundle: true,
  outdir: 'src/public',
  format: 'esm',
  target: ['es2022'],
  minify: true,
  sourcemap: false,
  define: { 'process.env.LOG_LEVEL': JSON.stringify('error') },
});
