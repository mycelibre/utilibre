# Go application source builds

This recipe prepares and builds Anubis 1.27.0, OpenGist 1.15.2 and Wakapi 2.18.2 from the corresponding source offers. It pins the source archive, compiler version, module archives, repaired source files and final Go locks. Its outputs are local executables and a prepared source tree.

| Role | Source archive | Linux amd64 Go SDK | Built executables |
|---|---|---|---|
| Anubis | [anubis-utilibre.tar.gz](https://tools.utilibre.org/utilibre-source/anubis-utilibre.tar.gz) | 1.26.12 | Anubis and the yeet packaging tool |
| OpenGist | [opengist-utilibre.tar.gz](https://tools.utilibre.org/utilibre-source/opengist-utilibre.tar.gz) | 1.27.5 | OpenGist with embedded frontend assets |
| Wakapi | [wakapi-utilibre.tar.gz](https://tools.utilibre.org/utilibre-source/wakapi-utilibre.tar.gz) | 1.27.5 | Wakapi and its healthcheck |

With Python 3.13, GNU patch and the matching Go SDK on the path, supply the downloaded archive and a new output directory. Set GOPATH and GOCACHE to private scratch directories. Go uses its normal module authentication during the initial download. To replay from a populated module cache, set GOPROXY=off.

```sh
python3 build.py anubis /path/to/anubis-utilibre.tar.gz /scratch/anubis-build
python3 build.py opengist /path/to/opengist-utilibre.tar.gz /scratch/opengist-build
python3 build.py wakapi /path/to/wakapi-utilibre.tar.gz /scratch/wakapi-build
```

Anubis and OpenGist advance klauspost/compress from v1.18.7 to v1.20.2 and retain the prior go-jose v3 RSA repair. Anubis also builds blakesmith/ar with a checked unsigned archive-member size. Its yeet packager links that reader and the updated compression module. The recipe exercises ordinary ar reads and writes, Debian packaging, and the application's native tests.

Their output's `source/go.work` selects the local repaired providers. Keep it with `source/go.mod`, `source/go.sum` and `source/utilibre-deps/` when rebuilding. The root lock retains the upstream ar and JOSE identities for source scanning. The publicly offered predecessor archives remain available for reproducing the deployed releases.

Wakapi uses a newer mockoidc caller and go-jose v4.1.9. Its archived v3 patch remains byte-identical as documentation in the prepared tree. The build verifies the pinned module locks, exercises normal OIDC redirects and callbacks with a loopback provider, and compiles the service and its healthcheck with their respective compiler settings.

The prepared Wakapi tree includes a self-contained rebuild command. From an unpacked successor archive, run `utilibre/build-adapter.sh /absolute/path/to/output` with an existing output directory and the pinned Go SDK. The command checks both module locks and builds the application and healthcheck.

## Caddy 2.11.7

The Caddy repair uses Smallstep certificates commit `6d5a251fbe01`, Step Crypto v0.92.0 and JOSE v4.1.9. With the Linux amd64 Go 1.27.5 SDK, run the following from this directory. The first command prepares an empty source directory from the official 2.11.7 buildable archive and verifies the module downloads. The second builds the standard Caddy command offline.

```sh
./prepare-caddy.sh /path/to/caddy_2.11.7_buildable-artifact.tar.gz /tmp/caddy-source
/tmp/caddy-source/utilibre/build-caddy.sh /tmp/caddy
```

The versioned source bundle can also be unpacked and built directly with its included `utilibre/build-caddy.sh`. The build verifies the root locks and the complete vendored file manifest. The upstream module graph retains a JOSE v3 metadata edge. The Linux executable links JOSE v4.

## FerretDB 2.7.0

Use the November 9 FerretDB corresponding-source archive and the Linux amd64 Go 1.26.12 SDK. The first command verifies the archive and prepares a fresh tree with the FerretDB module locks. The second runs the MCP and utility tests and builds the database executable.

```sh
./prepare-ferretdb.sh /path/to/ferretdb-utilibre.tar.gz /tmp/ferretdb-source
/tmp/ferretdb-source/UTILIBRE-REBUILD.sh /tmp/ferretdb
```

The build uses OpenTelemetry v1.47.0, x/net v0.64.0 and x/crypto v0.60.0. For an offline rebuild, supply a Go module cache or file proxy populated from these exact locks.
