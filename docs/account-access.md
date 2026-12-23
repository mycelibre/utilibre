# Accounts and invitations — reviewed 23 December 2026

Use **Accounts & sign-in** to see how to enter a service. Where new requests
are open, the link prepares a draft in the visitor's email app. Approval is
manual and unrelated to donations. The portal stores no requests or passwords.

## What stays available

We are reviewing services that require a Utilibre identity for the whole task.
Keep tools with independent credentials, a device token, local access or a useful
guest path. An invitation label alone cannot distinguish these cases.

| Decision | Providers | Access |
| --- | --- | --- |
| Close new requests and retain sign-in | Donetick, KitchenOwl, Wakapi | Use an existing approved Utilibre identity. A circle or household invitation needs sign-in. A Wakapi editor key belongs to a signed-in account. |
| Review separately and keep available | Actual Budget, Candlr, Grist, Projects, TRIP | Check local work, shared access, ownership of stored records and any extra service permissions before changing access. |
| Preserve shared use | ByteStash, Linkding, OpenGist, Penpot, Rallly, Reactive Resume, Vikunja, Wishlist | An organizer or author may need an account. Protect existing links, including votes, published work and previews. Check the deployed sharing settings before considering any change. |
| Preserve independent access | addy.io, Beaver, Bookplate, Calino, FMD, FreshRSS, Galene, LiberaForms, Radicale, Wallabag | These services have their own access controls. Existing registration restrictions still apply. |

The three closed request links affect only the portal. Decline new requests
for these tools. An approved identity can already be eligible for several
services, and an app may create a profile on first sign-in. Keep the shared
login, groups, app sessions and editor keys intact. No shutdown is scheduled.

### Before withdrawing an endpoint

1. Recheck effective access, pending invitations, guest links, device clients,
   app accounts and saved work with read-only counts. Include earlier login
   methods. Keep identity details and counts out of the public record.
2. Confirm any remaining accounts and records belong to the operator or to
   documented tests. If there are no other users or dependent links, record
   that outcome privately and retire without an advance campaign. Empty
   activity tables and an empty request inbox alone cannot establish this.
3. If anyone else may depend on the service, give notice and time to export
   before shutdown. Provide private assistance via admin@utilibre.org.
   In KitchenOwl use Household settings → Danger zone → Export. In Donetick
   copy schedules and save attachments separately. In Wakapi keep needed
   reports and disconnect editors. Never request a password, API key or
   private document.
4. Stage withdrawal of that service alone with a rollback path. Recheck
   dependent links and sign-in for retained apps. Handle live deletion,
   backup expiry and downloaded copies separately under the published
   retention rules. Closing requests authorizes no deletion.

## Access instructions

| Service | Native access | What to tell a visitor |
| --- | --- | --- |
| CV / Reactive Resume, Penpot, Actual, Rallly | Approved Authentik account; app-specific Utilibre/OpenID button | Use an existing Utilibre account. Request access if it has not been approved. App/team/document permissions remain separate. |
| CryptPad | Its own native guest mode and self-registration | Create an account in CryptPad to retain ownership. It is separate from Utilibre login. Keep recovery information and exports. Current allowance: 25 MiB/account, 5 MiB/file. |
| LiberaForms | Native invited creator account and encryption keys | Request creator access; respondents use the published form link without an account. Back up the private encryption key separately from the account password. |
| Galene | Native moderator account; native expiring guest links | Request hosting access only to organize. Guests open the moderator's invitation directly. Four clients total, including the moderator. |
| FMD | Native registration token and device account | Request registration access, configure the Android app with this server, and retain FMD recovery credentials. The server's registration token is reusable, not a single-use Authentik invitation. |
| FreshRSS | Existing native accounts | Sign in; new account requests remain closed. |
| Wallabag | Separately approved native username/password account; optional native MFA | Request access through its catalogue card. No OpenID auto-enrolment, public registration, shared account or API client access. |
| Mumble | Native client and shared access password | A browser/Utilibre account is not a voice client or the room password. |

For approved Utilibre accounts, the existing `deployment/identity/invite-user.py`
creates a native single-use invitation with a 48-hour expiry. It fixes the
approved username/email, requires email verification and an authenticator, and
grants no administrator role. **It sends email:** invoke only for a specifically
approved recipient. No invitations were sent during this review. The local
`check-invitation.py` test captures mail and rolls back its synthetic account;
it checks missing-token rejection, fixed identity, email verification, MFA,
non-admin membership and single use.

Wallabag is provisioned through its native `fos:user:create` command after
approval, with a unique password entered privately and no administrator grant.
Do not reuse the owner account or put passwords in shell arguments/history.
The app's native configuration offers authenticator setup and account deletion;
the operator can assist with lost access. The 10 October public check used only
temporary native accounts, not a real invitation or owner credential.

Use LiberaForms' own invitation controls and Galene's `/invite` controls rather
than sharing owner passwords. Galene's room guide covers `/unlock`, short guest
invitations, and disconnection when the last moderator leaves. FMD has a native
instance registration token; disclose it privately only to approved users and
plan rotation if it is disclosed. Do not claim per-recipient expiry that FMD's
current configuration does not provide.

Authentik password recovery requires verified email and the existing
authenticator. Lost-MFA cases need administrator review. LiberaForms and FMD
have separate credentials; password resets cannot reconstruct missing document
or device decryption keys. Signing out of Authentik does not necessarily end an
already-issued application session: sign out in each application too.

Portal checks cover visible request links, service-specific subjects, the
correct Galene room URL, closed FreshRSS registration, and English/Spanish
mobile/desktop rendering. They do not establish Android device recovery or
email-provider delivery to every recipient.

## Native additions, 9 October 2026

Donetick and Projects use the existing approved-account OIDC flow with separate application permissions. Donetick creates a separate circle per account; joining requires circle-administrator approval. Projects does not grant administrator rights to new accounts. Both have passed actual public HTTPS/OIDC account and isolation checks and are available through the portal; the separate application permissions remain.

Beaver uses its own operator-provisioned email/password accounts. Public registration, trusted-email bypass and email recovery are disabled; an existing Utilibre identity does not automatically create a Beaver account. Its guide explains native API-token revocation and account deletion. No custom registration or account-merging service was added.

Family Chess needs no account. Its game code allows access, and a vacant player seat can be claimed by anyone holding that code. Browser sessions identify occupied seats; this is not a private invitation or identity system. Actual public two-player/spectator, live-update and mobile checks passed; the portal launch is active.

TRIP additionally requires membership in its native service-specific identity group, alongside existing approval and verified-email checks. Ordinary OIDC users receive no administrator role. The tested native administrator account-deletion flow must be paired with removing that service grant; deleting the app account alone would otherwise allow a new empty account at the next sign-in.
