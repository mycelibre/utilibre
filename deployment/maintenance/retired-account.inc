# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
    charset utf-8;
    default_type text/html;
    add_header Cache-Control "no-store" always;
    add_header Referrer-Policy no-referrer always;
    add_header X-Content-Type-Options nosniff always;
    add_header X-Robots-Tag "noindex, nofollow" always;
    add_header Content-Security-Policy "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" always;
    location / {
      return 410 '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Utilibre</title><main><h1>Retiramos este servicio de Utilibre</h1><p>Tu cuenta de Utilibre sigue disponible para otras herramientas. Si necesitás ayuda con tus datos, escribí a admin@utilibre.org sin adjuntar archivos ni contraseñas.</p><p><a href="https://tools.utilibre.org/utilibre-source/">Código fuente</a> · <a href="https://utilibre.org/es/">Volvé a Utilibre</a></p><section lang="en"><h2>Utilibre has retired this service</h2><p>Your Utilibre account still works with other tools. For help with stored data, email admin@utilibre.org without including files or passwords.</p><a href="https://tools.utilibre.org/utilibre-source/">Source code</a> · <a href="https://utilibre.org/en/">Return to Utilibre</a></section></main></html>';
    }
