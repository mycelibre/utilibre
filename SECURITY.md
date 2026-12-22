# Report a security issue

Email [admin@utilibre.org](mailto:admin@utilibre.org) in English or Spanish,
or use the [private GitHub report form](https://github.com/mycelibre/utilibre/security/advisories/new).
Please keep details out of public issues, comments and pull requests.

Para avisarnos en privado, escribí a [admin@utilibre.org](mailto:admin@utilibre.org).
Podés consultar el [alcance y las condiciones en español](https://utilibre.org/es/seguridad).

## What we maintain

We accept reports about the Utilibre portal, integration code, deployment
configuration and services we operate on `utilibre.org` and its subdomains.
This includes issues in upstream software that affect a Utilibre instance.
We may coordinate with the relevant upstream maintainers. We maintain the
current deployment and do not promise backports to older snapshots.

## What to send

Identify the affected service or repository path. Include the version or
commit if known, what happened, the impact and safe steps to reproduce it
with fictional data. Omit passwords, tokens, private links, documents and
other people's data.

Use only your own accounts and fictional data. Avoid disruptive tests. Stop
if you encounter someone else's data and report the circumstances privately.
Third-party services are outside our authority, even when Utilibre connects
to them. See the [published policy](https://utilibre.org/en/security) for
the precise scope and good-faith research conditions.

We aim to acknowledge reports within a few days. This is a volunteer
project and response times vary. Please allow time to investigate and
coordinate disclosure.

## Coordinating a response

The maintainer records receipt and initial reply dates privately, acknowledges
the reporter and identifies the affected release and component. Reproduce
the reported behavior with synthetic data in isolation. Coordinate upstream
fixes privately when a dependency is involved. Keep the reporter updated on
the correction, temporary workarounds and the proposed disclosure date.

Verify the fix and regression tests before release. Confirm which deployed
versions received it. Publish affected and fixed versions, impact, available
mitigations and assigned identifiers in the release notes or advisory when
safe to disclose. Offer credit to each reporter and ask how they wish to be
named. Respect requests for anonymity and never publish private contact
details. Retain the dates and disclosure decision for later review.

To report harmful content or misuse, use the [abuse contact](https://utilibre.org/en/abuse).
The machine-readable security contacts are in [security.txt](https://utilibre.org/.well-known/security.txt).
