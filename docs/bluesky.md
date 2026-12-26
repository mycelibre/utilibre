# Utilibre on Bluesky

[Utilibre’s public profile](https://bsky.app/profile/utilibre.org) uses
`@utilibre.org`. The handle identifies the domain, without implying a platform
endorsement. Keep the existing TXT record at `_atproto.utilibre.org`
for the life of the handle.
DNS is the only proof. A 404 at `/.well-known/atproto-did` is expected.

On 26 December 2026 DNS, the PLC document, the resolver and the public profile
agreed. The profile advertised a [first-party RSS feed](https://bsky.app/profile/did:plc:ow2fsfayibo46qkav44yplfl/rss)
using its permanent identifier. Its RSS 2.0 channel linked to the account.
About links to both feeds directly. Only the visitor choosing an external
link or subscribing in their own reader needs to contact that network.
[Mastodon proof and author credit](mastodon.md) are separate.

## Check the binding manually

Run this one-off Node 24 check from a network with public DNS. It reads a
single TXT answer set and makes three anonymous HTTPS requests. Keep it
outside the application, builds and scheduled checks. Compare the result
with the visible handle at the profile link above.

```sh
node --input-type=module <<'JS'
import { Resolver } from 'node:dns/promises';
const handle = 'utilibre.org', did = 'did:plc:ow2fsfayibo46qkav44yplfl';
const owner = '_atproto.' + handle, api = 'public.api.bsky.app';
const dns = new Resolver({ timeout: 3000, tries: 1 });
const label = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;
function validAlias(value) {
  if (typeof value !== 'string' || !value.startsWith('at://') || value.length > 258) return false;
  const labels = value.slice(5).split('.');
  return labels.length >= 2 && labels.every(x => label.test(x)) && /^[a-z]/i.test(labels.at(-1));
}
async function get(host, path) {
  const r = await fetch('https://' + host + path, {
    signal: AbortSignal.timeout(10000), redirect: 'error', credentials: 'omit',
  });
  if (!r.ok) throw Error();
  return r.json();
}
async function check(host, expected, read) {
  let observed, result;
  try {
    observed = await read();
    result = JSON.stringify(expected) === JSON.stringify(observed) ? 'match' : 'mismatch';
  } catch (e) {
    result = host === owner && ['ENOTFOUND', 'ENODATA'].includes(e.code) ? 'missing' : 'unobserved';
  }
  if (result !== 'match') process.exitCode = 1;
  console.log(JSON.stringify({ time: new Date().toISOString(), host, expected, observed, result }));
}
await check(owner, ['did=' + did], async () => (await dns.resolveTxt(owner))
  .map(parts => parts.join('')).filter(s => /^\s*did(?:\s|=|$)/i.test(s))
  .map(s => /^did=did:[a-z0-9]+:[\w.:%-]+$/.test(s) ? s : 'malformed'));
await check('plc.directory', [did, 'at://' + handle], async () => {
  const doc = await get('plc.directory', '/' + did);
  return [doc.id, doc.alsoKnownAs?.find(validAlias)?.toLowerCase()];
});
await check(api, [did], async () => [
  (await get(api, '/xrpc/com.atproto.identity.resolveHandle?handle=' + handle)).did,
]);
await check(api, [did, handle], async () => {
  const p = await get(api, '/xrpc/app.bsky.actor.getProfile?actor=' + handle);
  return [p.did, p.handle];
});
JS
```

Four matches mean setup is complete. A missing record needs confirmation
against the authoritative zone. A timeout or unavailable service leaves the
check unobserved. Retry later. On a mismatch, hold the identity change and
compare with authoritative DNS and the owner’s existing account before
proposing any repair. The [handle rules](https://atproto.com/specs/handle)
and [DID rules](https://atproto.com/specs/did) explain the two directions.
The first valid handle wins even when a later alias matches.

## Check an authorized release

From outside the hosting network, make one anonymous GET per path with a
10-second timeout, no cookies and no automatic redirects. Use `Accept: text/html`
for the pages. Inspect the original HTML before scripts run and compare
against the selected release and revision.

- On `/en/` and `/es/`, expect one Organization with ID
  `https://utilibre.org/#organization` referenced by WebSite. Its `sameAs`
  lists Mastodon then Bluesky. Each footer has one direct link per network.
- On `/en/about` and `/es/acerca`, check both handles, both RSS links and
  the localized private reporting link. Check `/en/transparency` and
  `/es/transparencia` too. These pages and the homepages have one Mastodon
  proof and no creator.
- On `/en/guides/private-photo` and `/es/guias/foto-privada`, check one
  Mastodon proof, one Mastodon creator, the localized canonical, alternates
  and Open Graph fields. Fetch `/brand/png/icon-512.png` once as an image
  and verify it decodes. On `/en/my-utilibre`, expect neither head tag.
  Only clean homepages should have the publisher.
- Expect HTTP 200, first-party images and the correct language. Stop on
  unexpected redirects, challenges, stale HTML or any mismatch. Review the
  affected route before proceeding. Previously shared cards can stay cached.

## Recovery only if the binding breaks

1. In the existing account open **Settings → Account → Handle → I have my
   own domain**. Enter `utilibre.org` without `@`, scheme, path or trailing
   dot. Compare the displayed DID with `did:plc:ow2fsfayibo46qkav44yplfl`.
   Stop on a different DID and resolve ownership first.
2. Only with owner approval and confirmed absence at the authoritative DNS
   provider, restore one TXT record named `_atproto` in the `utilibre.org`
   zone with value `did=did:plc:ow2fsfayibo46qkav44yplfl` and default TTL.
   Check the provider appends the zone once. Omit literal quotes. Preserve
   unrelated records. Never overwrite another proof or add a competing one.
3. Wait for propagation. Check forward DNS again. If the account still needs
   the switch, use **DNS Panel → Verify DNS Record → Update to utilibre.org**
   when offered. Skip the switch for an active handle. Repeat all four checks
   and inspect the public profile. See [Bluesky’s instructions](https://bsky.social/about/blog/4-28-2023-domain-handle-tutorial).
4. Recheck the TXT record when migrating DNS. For a portal regression,
   reverse just the Bluesky links, publisher addition, associated tests and
   documentation. Rebuild, retest and use the normal release process.
   Keep the DNS proof, account, Mastodon integration and other changes intact.

## Standard.site photo guides

[Standard.site](https://standard.site/docs/verification/) connects a publication
and its documents to records in the publisher’s AT Protocol repository. The
English and Spanish photo guides have separate document records under one
publication. Each record links to the original guide. Readers can use the
guides without an account. The portal does no record lookup during a visit.

Before releasing these references, check that the public account still matches
the DID above. Read the three records directly from its current PDS with
`com.atproto.repo.getRecord`. Check the exact URI, type and values. Stop if a
record is missing or different. Compare the titles and descriptions against
the photo entry in the guide index. The publication date comes from the
[7 October release checkpoint](seo-growth.md).

| Collection | Record key | Expected destination |
| --- | --- | --- |
| site.standard.publication | `3n5m47s2mbhla` | `https://utilibre.org` |
| site.standard.document | `3n5m47s2mbila` | `/en/guides/private-photo` |
| site.standard.document | `3n5m47s2mbjla` | `/es/guias/foto-privada` |

Both documents must name the same publication URI in `site`. Build each URI
as `at://<DID>/<collection>/<key>`. Check the proof after an authorized release.
The exact path `/.well-known/site.standard.publication` must return 200 and
just the publication URI as plain text. A home page link is only a discovery
hint. Check each guide’s original HTML for one matching
`link[rel="site.standard.document"]`. Other guides, filtered pages, previews
and personal collections must have neither document link. Keep DNS handle
verification separate. The AT Protocol handle path stays absent.

If the proof, language mapping or account changes, withhold the references
until reconciled. To roll back this pilot, reverse only the Standard.site
patch through the portal release procedure. Preserve the handle, Mastodon
and Bluesky links, existing articles and public records. Record changes
require a separate owner decision. Public copies can persist.
