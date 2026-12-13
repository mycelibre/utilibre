FROM scratch AS updates
ADD --checksum=sha256:a03c1dac54ffe24bd0e8478b37aa19d8f89186a9ccc90e2acac88ad809deb3b3 https://files.pythonhosted.org/packages/89/27/26e0ff3ad56081f0b33527ca308ff7ca75bbb6783013f63ba4f1f6cfa894/filelock-4.3.3-py3-none-any.whl /updates/filelock-4.3.3-py3-none-any.whl
ADD --checksum=sha256:f93785f536c0a3fd595dabf9fc00aea2d1538ca7953227933576a3586f6f77e5 https://files.pythonhosted.org/packages/b4/7d/48981b2d515ee26a484a505b7478ac0b03ef1084f560e752f37cc35a7452/lxml_html_clean-0.4.7-py3-none-any.whl /updates/lxml_html_clean-0.4.7-py3-none-any.whl
ADD --checksum=sha256:f3b60b20ffaadd4415ed7957212a38ac63fa4c5fa375bd0f4a797777940fad13 https://files.pythonhosted.org/packages/07/25/ee8c38ae72d66b844ce8eb9711ba905dba21ca1a8a0c960057c41cd23337/pip-26.3-py3-none-any.whl /updates/pip-26.3-py3-none-any.whl
ADD --checksum=sha256:c10585ac22c7f617a73d394eea29ba71d0356f350ae973b19043d1b017f80f54 https://deb.debian.org/debian/pool/main/c/ca-certificates/ca-certificates_20250419+deb13u1_all.deb /updates/ca-certificates_20250419+deb13u1_all.deb
ADD --checksum=sha256:e7f364ab275542ba9cfdf0c6bec9276fbac3ef6fe27d3a65674bd29ba3d32096 https://deb.debian.org/debian-security/pool/updates/main/s/shadow/passwd_4.17.4-2+deb13u1_amd64.deb /updates/passwd_4.17.4-2+deb13u1_amd64.deb
ADD --checksum=sha256:5573474d7bdfab60b27abdb6cbd5c5d4bf898e86d17fd8956eed6a4ebf1a4246 https://deb.debian.org/debian-security/pool/updates/main/s/shadow/login.defs_4.17.4-2+deb13u1_all.deb /updates/login.defs_4.17.4-2+deb13u1_all.deb
ADD --checksum=sha256:0637cf06d62cb22ef7b285b2e9b43a2ad6c27efcd6cc477e4b17115ded573031 https://deb.debian.org/debian-security/pool/updates/main/o/openssl/libssl3t64_3.5.10-1~deb13u1_amd64.deb /updates/libssl3t64_3.5.10-1~deb13u1_amd64.deb
ADD --checksum=sha256:15c713d20c7a6793d71cd1fc701410d4dd263ca4dd993361387dce1d48bb0bda https://deb.debian.org/debian-security/pool/updates/main/o/openssl/openssl-provider-legacy_3.5.10-1~deb13u1_amd64.deb /updates/openssl-provider-legacy_3.5.10-1~deb13u1_amd64.deb
ADD --checksum=sha256:e525d011b6f9911b831260b9204e421c0fc1c3bf007b0070d4928ee7f7f4b890 https://deb.debian.org/debian-security/pool/updates/main/o/openssl/openssl_3.5.10-1~deb13u1_amd64.deb /updates/openssl_3.5.10-1~deb13u1_amd64.deb
ADD --checksum=sha256:38a953472710e64f578ae2ed11ad62dba82544ac702e758113f858ec4028fe74 https://deb.debian.org/debian/pool/main/e/expat/libexpat1_2.11.0-2_amd64.deb /updates/libexpat1_2.11.0-2_amd64.deb
ADD --checksum=sha256:90a74c66778460125de9ad0858edb122567177f60c0a6d7ec37bbb563a392dc4 https://deb.debian.org/debian/pool/main/x/xz-utils/liblzma5_5.8.5-1_amd64.deb /updates/liblzma5_5.8.5-1_amd64.deb
ADD --checksum=sha256:1cc62d1a95fb8acc883f05f5141afc2be1ad6222acf7076ce7b0325716ae7170 https://deb.debian.org/debian/pool/main/libs/libseccomp/libseccomp2_2.6.2-2_amd64.deb /updates/libseccomp2_2.6.2-2_amd64.deb
ADD --checksum=sha256:7789bf0b2338b781de388d83d7c473f9386c9ef638af110b5c1b3d1debb36f00 https://deb.debian.org/debian/pool/main/s/sqlite3/libsqlite3-0_3.54.1-2_amd64.deb /updates/libsqlite3-0_3.54.1-2_amd64.deb

FROM utilibre-kitchenowl:runtime-slim-20261207
USER root
RUN --network=none --mount=type=bind,from=updates,source=/updates,target=/updates,readonly <<'SH'
set -eu
export DEBIAN_FRONTEND=noninteractive
apt-get --no-download -s --only-upgrade install /updates/*.deb > /tmp/upgrade-plan
if grep -Eq "^(Remv|Purg) " /tmp/upgrade-plan; then exit 1; fi
test "$(grep -c ^Inst /tmp/upgrade-plan)" -eq 10
dpkg --force-confold -i /updates/*.deb
test -z "$(dpkg --audit)"
rm /tmp/upgrade-plan
PYTHONPATH=/updates/pip-26.3-py3-none-any.whl /opt/venv/bin/python -m pip --disable-pip-version-check install --no-index --no-deps --no-cache-dir --no-compile /updates/filelock-4.3.3-py3-none-any.whl /updates/lxml_html_clean-0.4.7-py3-none-any.whl
SH
USER 1000:1000
