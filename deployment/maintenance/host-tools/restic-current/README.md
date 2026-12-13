# Restic 0.20.0 build

These locks reproduce the Storage Box wrapper's deployed Restic executable
from upstream commit `9c88ff768f10c192dc6a87619a65a16374080e33` with Go 1.27.5.
The locks pin `github.com/klauspost/compress` v1.20.3.

[Restic source archive](https://codeload.github.com/restic/restic/tar.gz/9c88ff768f10c192dc6a87619a65a16374080e33) ·
[Go SDK archive](https://go.dev/dl/go1.27.5.linux-amd64.tar.gz)

Create separate module cache and output directories. With the verified archives
and retained compiler image on a disposable build host, run the two phases in
order.

```sh
./build.sh download /path/to/restic-source.tar.gz /path/to/go-sdk.tar.gz /path/to/modules /path/to/output
./build.sh build /path/to/restic-source.tar.gz /path/to/go-sdk.tar.gz /path/to/modules /path/to/output
```

The download phase checks the selected modules against the Go checksum database.
The build phase verifies the module cache with networking disabled and accepts
only the SHA-256 of the deployed executable. The December 11 replay produced
byte-identical output. Output goes to the supplied directory for review.

The November 12 recipe and its adjacent `restic/` locks are the historical
Restic 0.19.1 reproduction inputs.
