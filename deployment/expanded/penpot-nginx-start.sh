#!/bin/sh
set -eu

# Penpot's original entrypoint generates this file before invoking our command.
# Its frontend has a one-CPU quota; auto creates 16 workers on this VM and
# exhausted the 256 MiB limit. Keep the upstream proxy and application config.
# Penpot 2.19.5 render.html requests a separate config. Keep its request
# origin for internal exports and pass neither the public URL nor login settings.
app=/var/www/app
if [ -f "$app/version.txt" ] && [ "$(cat "$app/version.txt")" = 2.19.5 ] &&
   grep -Fq './js/config-render.js?' "$app/render.html" &&
   [ ! -e "$app/js/config-render.js" ] && [ ! -L "$app/js/config-render.js" ]; then
    (set -C
     printf '%s\n' 'var penpotFlags = "disable-telemetry disable-google-fonts-provider";' > "$app/js/config-render.js")
fi

config=/etc/nginx/nginx.conf
grep -Eq '^worker_processes [^;]+;' "$config"
grep -Eq 'worker_connections [0-9]+;' "$config"
sed -i \
  -e 's/^worker_processes [^;]*;/worker_processes 1;/' \
  -e 's/worker_connections [0-9]*;/worker_connections 4096;/' "$config"
nginx -t
exec nginx -g 'daemon off;'
