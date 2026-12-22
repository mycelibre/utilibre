# Local operator preview

The assembler checks seven installed amd64 image IDs and the SHA-256 of
their matching source bundles. It requires the operator's Docker images,
Compose, Python 3.11 or newer and the existing public source archives in
`/opt/utilibre/toolbox-public`. It never pulls images or copies application
volumes, accounts, credentials or customer files.

On an isolated test host with these prerequisites, assemble into a new,
disk-backed directory. Check the generated Compose configuration and keep
the verified local tags unchanged until startup.

```sh
python3 -IB deployment/intranet/prepare.py "$HOME/utilibre-preview"
docker compose -f "$HOME/utilibre-preview/compose.json" config --quiet
docker compose -f "$HOME/utilibre-preview/compose.json" up -d --pull never
docker compose -f "$HOME/utilibre-preview/compose.json" down
```

Open the loopback address `http://127.0.0.1` with ports 18701 through
18707 respectively for BentoPDF, Excalidraw, draw.io, Image Scrubber,
OmniTools, Offline QR and CyberChef. Each has its own origin and source
link under `/utilibre-source/`. The PDF asset path is rewritten to the
fixed loopback origin. Camera access is disabled. Browser data remains
on the workstation when containers stop.

On 22 December the generated configuration validated. Individual images
were exercised independently without an Internet route. PDF merge, split,
compression, English and Spanish OCR and a JPEG compression produced
downloads. The test did not start the complete Compose stack. Some optional
OmniTools requests were blocked. A fresh PDF or OmniTools tab still needed
its local server. This preview is for one workstation. Do not expose it on
a LAN by changing the listen address. A distributable school installation
needs independent images, secure origins, updated asset paths, repeatable
builds, matching source offers and a tested update and retirement process.
