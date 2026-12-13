# Kernel activation — 26 November 2026

Verification passed at 2026-11-26T03:05:48.575200+00:00. The VM is running `6.12.118+deb13-cloud-amd64` on a new boot. All 178 production containers recovered with their expected images. The ingress rules, public response baseline, native PDF/core checks and running-kernel scan passed.

**0 unresolved critical / 30 high records remain.** The thirty high records concern the unresolved ACL caller migration. Nineteen kernel matches disappeared after booting the vendor update; eight other kernel matches retain narrow exposure mitigations, and twelve are not applicable to the verified deployment. Kernel code is not declared fully patched.

Private evidence: `/var/lib/utilibre-maintenance/security-20261126/kernel-reboot/result.json` and, if all final gates passed, `final-state.json` in the parent directory.

See the [maintenance record](security-2026-11-26.md) for source repairs, remaining ACL work and limits.
