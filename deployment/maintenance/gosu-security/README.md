# Rebuilding the released gosu helper

On Linux amd64, run the following command with the gosu 1.19 source archive, the Go 1.27.5 Linux amd64 SDK archive and a new output path. The build checks both archive digests, verifies the two modules against the committed locks and requires the executable to match the released SHA-256. It uses a private temporary directory and leaves the resulting binary at the path supplied.

```sh
./build-current.sh gosu-1.19.tar.gz go1.27.5.linux-amd64.tar.gz ./gosu
```

[gosu source archive](https://codeload.github.com/tianon/gosu/tar.gz/refs/tags/1.19) · [Go SDK archive](https://go.dev/dl/go1.27.5.linux-amd64.tar.gz)

The root `go.mod` and `go.sum` are the inputs for this helper. The October image fixtures use the Go 1.26.9 compiler and their own reviewed lock pair in `dependency-review/`. The October build, check and scan commands default to the dependency-patched candidate, also selectable with `--dependencies`. For historical rollback reproduction only, `--historical-compiler-only` selects the archived upstream locks and original compiler-only images. Rebuilding October images uses the historical candidate tags and receipt directories.
