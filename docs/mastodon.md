# Mastodon profile and publication credit

The official portal links to [@utilibre@mastodon.social](https://mastodon.social/@utilibre).
Only the public origin `https://utilibre.org` can claim this identity. The
footer and About page use direct links. On 26 December 2026 the profile
advertised the [account feed](https://mastodon.social/@utilibre.rss). Both
anonymous GETs returned 200. Its RSS channel linked to the exact profile.
Visitors contact Mastodon when they follow those links or subscribe in their
own reader. Copying a page link uses only the configured origin and localized
publication path.

## After an authorized release

1. Check the original HTML from outside the hosting network. Use the command
   below and inspect both homepage languages, both Transparency pages, a
   credited guide pair, the personal shell and the image. Compare the result
   with the selected build. Check the final URLs, localized text and image.
   Stop on a login, challenge, consent wall, incorrect host, stale page,
   oversized response or unexpected tag. Correct only the affected route or
   cache entry. Keep ordinary access protections in place.
2. In **Preferences → Public profile → Edit profile**, retain Website
   `https://utilibre.org/` and Transparency `https://utilibre.org/en/transparency`
   as separate fields. Save again if either is pending. Allow time, then check
   each indicator or its own `fields[].verified_at`. If one stays unverified
   after the HTML passes, remove just its value, save, restore and save again.
   A bio link cannot replace either field. GitHub controls the Source code page.
3. Review all public subdomains before granting publication credit.
   [Mastodon 5.0.4 accepts a subdomain of a permitted parent](https://github.com/mastodon/mastodon/blob/v5.0.4/spec/models/account_spec.rb#L476-L489).
   Check whether a visitor can control the head of public HTML, including
   through file delivery or redirects. Text in a fixed template and local
   exports alone do not confer that control. Keep the decision pending while
   file delivery remains unconfirmed. Keep existing settings unchanged during
   review. Profile link verification is independent.
   Newsletters receives third-party mail even when project announcements
   come only from the operator. Test the candidate gateway with
   `python3 -IB deployment/newsletters/test_attachments.py` on an isolated
   Linux test host with Docker, the pinned image already present, PyYAML,
   permission to use nsenter and a private disk-backed TMPDIR. The fixture
   checks downloads, inline raster types, ranges and missing files using
   invented mail only. Check both the installed gateway and the external
   proxy configuration before relying on that result. Preserve the download
   headers and private cache policy for /files/ through every proxy. A pass
   for this route does not establish safety for other publishing paths.
4. Once cleared, use **Preferences → Public profile → Verification → Author
   attribution → Websites allowed to credit you**. Add only `utilibre.org`,
   preserve other entries and save. For the next intended share use a clean
   guide URL that has not been shared before, for example the
   [Spanish photo guide](https://utilibre.org/es/guias/foto-privada) if fresh.
   Use one URL without media or a quote. Check the linked byline or
   `card.authors[].account.url` on a supported client. Cached cards may persist.
   Avoid cache-busting parameters. See [Mastodon's profile instructions](https://docs.joinmastodon.org/user/profile/),
   [account fields](https://docs.joinmastodon.org/entities/Account/) and
   [preview cards](https://docs.joinmastodon.org/entities/PreviewCard/).

<details>
<summary>Read-only HTML and image check for an authorized public release</summary>

Run from `portal/` with Node 24 and the locked dependencies. This separate
operator check makes 11 anonymous GETs plus up to two same-origin redirects per
request. The columns show requested path, language override, final path,
redirect count, HTTP status, type, decoded bytes, profile proofs and author
tags. For the two fields expect a single proof and no creator. The guide
pair needs both. The personal page and icon need neither. The check uses a
conservative limit of 1,000,000 bytes for verification. If the homepage is
too large, first reduce redundant HTML while preserving the no-script catalog.
Only consider About as a separate replacement after checking its live response.
Record any unresolved original field.

```sh
node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';

const site = 'https://utilibre.org';
const account = 'https://mastodon.social/@utilibre';
const pages = ['/', '/en/', '/es/', '/en/transparency', '/es/transparencia',
  '/en/guides/private-photo', '/es/guias/foto-privada', '/en/my-utilibre',
  '/brand/png/icon-512.png'];
for (const path of pages) for (const language of (path === '/' ? ['', 'en', 'es'] : [''])) {
  const image = path.endsWith('.png');
  const controller = AbortSignal.timeout(10000);
  let url = new URL(path, site), redirects = 0;
  try {
    let r;
    for (;;) {
      r = await fetch(url, { signal: controller, redirect: 'manual', credentials: 'omit',
        headers: { Accept: image ? 'image/png' : 'text/html', ...(language ? {'Accept-Language': language} : {}) } });
      if (![301, 302, 303, 307, 308].includes(r.status)) break;
      await r.body?.cancel();
      const next = new URL(r.headers.get('location') || '', url);
      assert(++redirects <= 2 && next.origin === site && !next.username && !next.password);
      assert(pages.includes(next.pathname) && !next.search && !next.hash);
      url = next;
    }
    const type = r.headers.get('content-type')?.split(';')[0];
    assert(r.status === 200 && type === (image ? 'image/png' : 'text/html'));
    const chunks = [];
    let bytes = 0;
    for await (const chunk of r.body) {
      bytes += chunk.length;
      assert(bytes <= 2_000_000);
      chunks.push(chunk);
    }
    const body = Buffer.concat(chunks);
    let me = 0, authors = 0;
    if (image) assert(url.pathname === path && body.subarray(0, 8).toString('hex') === '89504e470d0a1a0a');
    else {
      const { document } = parseHTML(body.toString('utf8'));
      const h = document.head;
      const canonical = h.querySelector('link[rel="canonical"]')?.href;
      const links = h.querySelectorAll('link[rel~="me"]');
      const credits = h.querySelectorAll('meta[name="fediverse:creator"],meta[property="fediverse:creator"]');
      me = links.length;
      authors = credits.length;
      if (language) assert.equal(document.documentElement.lang, language);
      const expected = path === '/' ? ['/', '/en/', '/es/'] : [path];
      assert(expected.includes(url.pathname) && canonical === site + (path === '/' ? '/' + document.documentElement.lang + '/' : path));
      assert(document.querySelector('main h1') && document.querySelector('footer a[href="' + account + '"]'));
      assert(me === Number(!path.endsWith('my-utilibre')) && authors === Number(/\/(guides|guias)\//.test(path)));
      if (me) assert(links[0].href === account && bytes < 1_000_000);
      if (authors) assert(credits[0].getAttribute('name') === 'fediverse:creator' && credits[0].content === '@utilibre@mastodon.social');
    }
    console.log(path, language || '-', url.pathname, redirects, r.status, type, bytes, me, authors);
  } catch {
    console.error(path, language || '-', 'needs review');
    process.exitCode = 1;
  }
}
JS
```

</details>

## Rollback

For a credit-only problem the owner can remove the publication domain while
retaining profile verification. For a portal regression revert only the
profile integration commit, rebuild, retest and release through the normal
procedure. Check the raw head, footer, About and copy controls against the
previous version in both languages. Preserve other identities, upstream
credits and saved collections. Existing previews may outlive the change.
