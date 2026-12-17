"""Read a local OCI layout. Verify that one package layer preserves the locked image."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import re
import stat

from prepare import HERE, checked_bytes


def check_config(old, new):
    # Compare everything except the two lists which must grow by exactly one.
    if old.get("architecture") != "amd64" or old.get("os") != "linux":
        raise ValueError("Unsupported base platform")
    if (new.get("history", [])[:-1] != old["history"] or
            len(new["history"]) != len(old["history"]) + 1 or
            new["history"][-1].get("empty_layer", False)):
        raise ValueError("Expected one new filesystem history record")
    ids = new["rootfs"]["diff_ids"]
    if not ids or ids[:-1] != old["rootfs"]["diff_ids"]:
        raise ValueError("Base image filesystem changed")
    if new != {**old, "history": new["history"], "rootfs": {**old["rootfs"], "diff_ids": ids}}:
        raise ValueError("Image configuration changed, including user, entrypoint or health check")


def verify(layout, manifest, candidate):
    spec = json.loads((HERE / "spec.json").read_bytes())
    if manifest not in spec["targets"] or spec["deployPermission"] is not False:
        raise ValueError("Unknown base image")

    def blob(digest):
        if not re.fullmatch(r"sha256:[0-9a-f]{64}", digest):
            raise ValueError("Invalid OCI digest")
        path = layout / "blobs/sha256" / digest[7:]
        if not stat.S_ISREG(path.lstat().st_mode):
            raise ValueError("Expected regular file")
        return path

    def document(digest):
        return json.loads(checked_bytes(blob(digest), digest[7:]))

    base, result = document(manifest), document(candidate)
    if (not result["layers"] or result["layers"][:-1] != base["layers"] or
            result != {**base, "layers": result["layers"], "config": result["config"]}):
        raise ValueError("Expected one additional layer on the locked base")
    old, new = (document(m["config"]["digest"]) for m in (base, result))
    check_config(old, new)
    for desc in [base["config"], result["config"], *result["layers"]]:
        path = blob(desc["digest"])
        with path.open("rb") as stream:
            if (path.stat().st_size != desc["size"] or
                    hashlib.file_digest(stream, "sha256").hexdigest() != desc["digest"][7:]):
                raise ValueError("OCI payload mismatch")
    layer = result["layers"][-1]
    if layer["mediaType"] != "application/vnd.oci.image.layer.v1.tar+gzip":
        raise ValueError("Unsupported update layer type")
    digest = hashlib.sha256()
    remaining = 128 * 1024**2
    with gzip.open(blob(layer["digest"]), "rb") as stream:
        while chunk := stream.read(1024**2):
            remaining -= len(chunk)
            if remaining < 0:
                raise ValueError("Update layer exceeds limit")
            digest.update(chunk)
    if new["rootfs"]["diff_ids"][-1] != "sha256:" + digest.hexdigest():
        raise ValueError("Uncompressed layer mismatch")
    return dict(base=manifest, candidate=candidate, layer=layer["digest"],
                stage="image-structure-only", deployPermission=False)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("layout", type=Path)
    parser.add_argument("manifest")
    parser.add_argument("candidate")
    args = parser.parse_args()
    print(json.dumps(verify(args.layout, args.manifest, args.candidate), sort_keys=True))
