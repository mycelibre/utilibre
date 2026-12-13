#!/usr/bin/env python3
"""Build a source successor in a fresh directory, without changing a deployed release."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tarfile
import zipfile

RECIPE = Path(__file__).resolve().parent
BASES = {
    "wakapi": ("9b6a11d6b12a77c5a932a5af152f0e3f71a66643ea295dcf53a62fa87c1a95c6", "go1.27.5"),
    "anubis": ("e40169249429a578c672cc0710ccf273403593410855fcd82dd53f7ad58e6e69", "go1.26.12"),
    "opengist": ("6886e2096afa69ee11d74b5aedfc957233db055f965b407bc9b44ff33f21208b", "go1.27.5"),
}
LOCKS = {
    "wakapi": ("36ba24dbf7400cbad46dcb29a0c17082fef7955009f12e8af760a30bef807db6",
               "be7aa6021dabc962b404200023db549e2cce62b6aa7212516042ed586b1db50a"),
    "anubis": ("434763e3c7a3a8eaf53847b54e90fa7142b745a6e781379418b4315d0c3631aa",
               "5ea75cce4a3e313c097ab672f9845d123718b909ae60f1cb58e46497a32cdf1c"),
    "opengist": ("e553cf5dfc9914b603ecb4b7aebd00f8fa2f9ab5dae0a31cd5129fb291101299",
                 "51cbaa71e023c57269f560401a1471034fac0def59bdf2c000f8b744ad3fb2ec"),
}
JOSE = "github.com/go-jose/go-jose/v3"
AR = "github.com/blakesmith/ar"
COMPRESS = "github.com/klauspost/compress"
MODULES = {
    JOSE: ("v3.0.5", "4e7e6b60541ab03bd402e573fc2c1264297e661726c5f53529ca14ae58625a27"),
    AR: ("v0.0.0-20190502131153-809d4375e1fb", "015878daba57ba5ce7228f772b843fffa847d99c7afeb308089bef77f433c510"),
    COMPRESS: ("v1.20.2", "f85b4729a966a3d0313310482a11b585f0be445a20b2ea0c967937fe14c17acc"),
}


def check(condition, message):
    if not condition:
        raise ValueError(message)


def verify(path, expected):
    with path.open("rb") as stream:
        check(hashlib.file_digest(stream, "sha256").hexdigest() == expected, f"Unexpected bytes in {path}")


def module_zip(module):
    version, expected = MODULES[module]
    ref = f"{module}@{version}"
    info = json.loads(subprocess.check_output(["go", "mod", "download", "-json", ref]))
    check((info["Path"], info["Version"]) == (module, version), f"Wrong module for {ref}")
    archive = Path(info["Zip"])
    verify(archive, expected)
    return archive


def local_module(module, name):
    # Extract the authenticated zip itself. A shared module cache can contain edited files.
    ref = f"{module}@{MODULES[module][0]}"
    target = Path("utilibre-deps") / name
    target.mkdir(parents=True)
    with zipfile.ZipFile(module_zip(module)) as archive:
        for member in archive.infolist():
            rel = Path(member.filename).relative_to(ref)
            check(".." not in rel.parts, "Invalid module path")
            if member.is_dir():
                continue
            dst = target / rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            with archive.open(member) as src, dst.open("xb") as out:
                shutil.copyfileobj(src, out)
    return target


def verify_locks(role):
    for filename, checksum in zip(("go.mod", "go.sum"), LOCKS[role], strict=True):
        verify(Path(filename), checksum)


def build_wakapi(out):
    for filename in ("go.mod", "go.sum"):
        shutil.copyfile(RECIPE / "wakapi-locks" / filename, filename)
    verify_locks("wakapi")
    # Keep the old source offer's patch postimage as documentation. The v4 build
    # no longer applies it, and its v3 imports are not part of this module.
    repair = Path("utilibre/jose-v3-jwk.go")
    verify(repair, "7593d1576566ed8330ceb98c8f0d077a82e6ab2fa5801f60abd24533e1e9293b")
    repair.rename(repair.with_suffix(".go.txt"))
    checksums = zip(LOCKS["wakapi"], ("go.mod", "go.sum"), strict=True)
    Path("utilibre/module-locks.sha256").write_text("".join(f"{h}  {name}\n" for h, name in checksums))
    adapter = Path("utilibre/build-adapter.sh")
    shutil.copy2(RECIPE / "build-wakapi.sh", adapter)
    Path("utilibre/BUILD.txt").write_text(
        "Wakapi 2.18.2 with mockoidc and go-jose v4.1.9. Use Go 1.27.5 linux/amd64.\n"
        "Create an output directory, then run utilibre/build-adapter.sh /path/to/output.\n"
        "The build uses the root go.mod and go.sum and tests normal loopback OIDC.\n"
        "The archived v3 patch in jose-v3-jwk.go.txt documents the prior release.\n"
    )
    subprocess.run([adapter.resolve(), out], check=True)
    verify_locks("wakapi")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("role", choices=BASES)
    parser.add_argument("source_archive", type=Path)
    parser.add_argument("output", type=Path, help="a new, exclusively owned directory")
    args = parser.parse_args()
    base_sha, compiler = BASES[args.role]
    verify(args.source_archive, base_sha)
    os.environ.update(GOENV="off", GOWORK="off", GOTOOLCHAIN="local", GOTELEMETRY="off",
                      GOFLAGS="-trimpath", GOARCH="amd64", GOOS="linux", GOAMD64="v1", CGO_ENABLED="0")
    os.environ.pop("GOEXPERIMENT", None)
    check(subprocess.check_output(["go", "env", "GOVERSION"], text=True).strip() == compiler,
          f"Expected {compiler}")
    out = args.output.resolve()
    out.mkdir()
    src = out / "source"
    src.mkdir()
    with tarfile.open(args.source_archive) as archive:
        archive.extractall(src, filter="data")
    os.chdir(src)

    if args.role == "wakapi":
        build_wakapi(out)
        return

    jose = local_module(JOSE, "jose")
    repair = Path("utilibre-recipes/jose-v3-jwk.go")
    verify(repair, "7593d1576566ed8330ceb98c8f0d077a82e6ab2fa5801f60abd24533e1e9293b")
    shutil.copyfile(repair, jose / "jwk.go")
    if args.role == "anubis":
        ar = local_module(AR, "ar")
        (ar / "go.mod").write_text(f"module {AR}\n\ngo 1.16\n")
        patch = Path(__file__).resolve().with_name("ar-member-size.patch")
        subprocess.run(["patch", "--batch", "--fuzz=0", "-p1", "-i", patch], cwd=ar, check=True)
        verify(ar / "reader.go", "5ea18d035a615d8d07e2851861244cd82f992f77cf68dc392002c010f564d523")

    ref = f"{COMPRESS}@{MODULES[COMPRESS][0]}"
    subprocess.run(["go", "mod", "edit", f"-require={ref}"], check=True)
    module_zip(COMPRESS)
    verify_locks(args.role)
    # Keep the declared module versions visible to the normal lock scanner.
    # Pin a workspace inside the prepared tree so ordinary builds use the same local providers.
    replacements = {JOSE: "./utilibre-deps/jose"}
    if args.role == "anubis":
        replacements[AR] = "./utilibre-deps/ar"
    workspace = Path("go.work")
    check(not workspace.exists(), "Unexpected workspace in the source offer")
    directives = [f"go {compiler.removeprefix('go')}", "use ."]
    directives.extend(f"replace {module} => {directory}" for module, directory in replacements.items())
    work_bytes = ("\n\n".join(directives) + "\n").encode()
    workspace.write_bytes(work_bytes)
    os.environ["GOWORK"] = str(workspace.resolve())

    def go(command, *args):
        subprocess.run(["go", command, "-p", "2", "-mod=readonly", *args], check=True)

    if args.role == "anubis":
        go("test", "-count=1", "-run", "^(TestReadHeader|TestReadBody|TestReadMulti|TestSimpleFile)$", AR)
        go("test", "-count=1", "-run", "^(TestDeb|TestMinimalFields)$", "github.com/goreleaser/nfpm/v2/deb")
        go("test", "./lib/config", "./lib/challenge/...", "./web")
        go("build", "-buildvcs=false", "-ldflags", "-s -w -X github.com/TecharoHQ/anubis.Version=v1.27.0",
           "-o", out / "anubis", "./cmd/anubis")
        go("build", "-buildvcs=false", "-o", out / "yeet", "github.com/TecharoHQ/yeet/cmd/yeet")
    else:
        go("test", "-tags=fs_embed", "./internal/config", "./internal/render", "./internal/i18n/...")
        go("build", "-tags=fs_embed", "-buildvcs=false",
           "-ldflags", "-X github.com/thomiceli/opengist/internal/config.OpengistVersion=v1.15.2",
           "-o", out / "opengist", ".")
    verify_locks(args.role)
    check(workspace.read_bytes() == work_bytes, "Build changed the pinned workspace")


if __name__ == "__main__":
    main()
