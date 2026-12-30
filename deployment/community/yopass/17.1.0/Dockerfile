# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
# The previous platform is pinned by its local image ID in inputs.json.
FROM utilibre-certificates:yopass-josefix-20261213 AS platform
FROM scratch
COPY --from=platform /usr/ /usr/
COPY --from=platform /etc/ /etc/
COPY --from=platform /var/lib/dpkg/ /var/lib/dpkg/
COPY root/ /
COPY public/ /public/
COPY yopass-server /yopass-server
COPY LICENSE /usr/share/licenses/yopass/LICENSE
COPY notices/ /usr/share/licenses/yopass/dependencies/
WORKDIR /
USER 1000
ENTRYPOINT ["/yopass-server"]
