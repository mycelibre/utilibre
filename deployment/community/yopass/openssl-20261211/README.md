# Yopass OpenSSL 3.5.10

Base image ID: `sha256:bf15fe3af2f2f52b8c43bc1aea275fe17e6c9c315556ebca0111ab74eceee464`.

Verify the base tag resolves to that ID. Verify the Debian Trixie Security
archive signature and match the package to `inputs.sha256`. Extract
`libssl3t64` into `root/` with `dpkg-deb -x`. Extract the package control
archive separately. Install its unedited `control` and `md5sums` as
`root/var/lib/dpkg/status.d/libssl3t64` and
`root/var/lib/dpkg/status.d/libssl3t64.md5sums`. Use the source and build
receipts to verify the existing file set, file modes, and base digest before
building with the Dockerfile and with build networking disabled.

Debian source and advisory are available from the
[Debian source package](https://packages.debian.org/trixie/source/openssl)
and [DSA-6682-1](https://lists.debian.org/debian-security-announce/2026/msg00604.html).
