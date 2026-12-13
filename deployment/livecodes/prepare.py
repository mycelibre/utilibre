#!/usr/bin/env python3
"""Stage the pinned upstream release with local assets and an isolated v9 sandbox."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import tarfile
import tempfile
import urllib.request

HERE = Path(__file__).resolve().parent
EDITOR = "https://html.utilibre.org"
PREVIEW = "https://html-preview.utilibre.org"
WORKSPACE = "workspace-v49-p2"


def download(spec, directory):
    path = directory / spec["url"].rsplit("/", 1)[-1]
    with urllib.request.urlopen(spec["url"], timeout=45) as response, path.open("wb") as target:
        shutil.copyfileobj(response, target)
    with path.open("rb") as source:
        actual = hashlib.file_digest(source, "sha256").hexdigest()
    if actual != spec["sha256"]:
        raise ValueError(f"Unexpected SHA-256 for {path.name}: {actual}")
    return path


def unpack(path, directory):
    directory.mkdir()
    with tarfile.open(path) as archive:
        archive.extractall(directory, filter="data")
    roots = list(directory.iterdir())
    if len(roots) != 1 or not roots[0].is_dir():
        raise ValueError(f"Expected one archive root in {path.name}")
    return roots[0]


def patch_release(workspace):
    old_preview = "https://live-codes.github.io/livecodes-sandbox/dist"
    old_local_preview = "http://127.0.0.1:8085"
    old_permissions = (
        "allow-same-origin allow-downloads allow-forms allow-modals allow-orientation-lock "
        "allow-pointer-lock allow-popups allow-presentation allow-scripts"
    )
    polyfill = r'<script\b[^>]*src="https://cdnjs\.cloudflare\.com/polyfill/v3/polyfill\.min\.js"[^>]*>\s*<(?:\\)?/script>'
    counts = dict.fromkeys(("preview", "permissions", "polyfill"), 0)
    for path in workspace.rglob("*"):
        if path.suffix not in {".js", ".html"}:
            continue
        text = path.read_text()
        updated = text.replace("https://cdn.jsdelivr.net/npm/", f"{EDITOR}/vendor/npm/")
        counts["preview"] += updated.count(old_preview)
        counts["permissions"] += updated.count(old_permissions)
        updated = updated.replace(old_preview, PREVIEW).replace(old_local_preview, PREVIEW)
        updated = updated.replace(old_permissions, "allow-same-origin allow-scripts")
        updated, removed = re.subn(polyfill, "", updated)
        counts["polyfill"] += removed
        if updated != text:
            path.write_text(updated)
    if not all(counts.values()):
        raise ValueError(f"Missing expected changes in pinned bundle: {counts}")


def prepare(stage, downloads, specs):
    release = unpack(download(specs["release"], downloads), downloads / "release")
    source = unpack(download(specs["source"], downloads), downloads / "source")
    sandbox = unpack(download(specs["sandbox"], downloads), downloads / "sandbox")
    editor = stage / "editor"
    workspace = editor / WORKSPACE
    workspace.mkdir(parents=True)
    for name in ("index.html", "app.html", "favicon.ico"):
        shutil.copyfile(release / name, workspace / name)
    shutil.copytree(release / "livecodes", workspace / "livecodes")
    shutil.copyfile(release / "sdk/livecodes.js", editor / "livecodes-sdk.js")
    patch_release(workspace)

    for name in ("index.html", "es.html", "editor.css"):
        shutil.copyfile(HERE / "ui" / name, editor / name)
    shutil.copyfile(HERE / "ui/editor.js", editor / "editor-v49-p2.js")
    shutil.copyfile(workspace / "favicon.ico", editor / "favicon.ico")
    notices = editor / "licenses"
    notices.mkdir()
    shutil.copyfile(source / "LICENSE", notices / "LiveCodes.txt")
    shutil.copyfile(sandbox / "LICENSE", notices / "LiveCodes-sandbox.txt")

    for name, spec in specs["packages"].items():
        package = unpack(download(spec, downloads), downloads / name.rsplit("/", 1)[-1])
        for asset in spec["files"]:
            target = editor / "vendor/npm" / name / asset
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(package / asset, target)
        shutil.copyfile(package / "LICENSE", notices / (name.replace("/", "-") + ".txt"))

    output = stage / "sandbox/v9"
    output.mkdir(parents=True)
    for name in ("index.html", "compiler.html"):
        text = (sandbox / "dist/v9" / name).read_text()
        boundary = "window.addEventListener('message', function (event) {"
        if text.count(boundary) != 1:
            raise ValueError(f"Unexpected message listener in {name}")
        # Restrict messages to the actual editor frame. The compiler additionally
        # checks that its bootstrap script comes from the immutable workspace.
        guard = f"\n        if (event.source !== parent || event.origin !== '{EDITOR}' || !event.data) return;"
        text = text.replace(boundary, boundary + guard)
        if name == "compiler.html":
            text = text.replace("event.data.scriptUrl) {",
                                f"typeof event.data.scriptUrl === 'string' &&\n            event.data.scriptUrl.startsWith('{EDITOR}/{WORKSPACE}/livecodes/')) {{")
        (output / name).write_text(text)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path)
    target = parser.parse_args().destination.resolve()
    if target.exists():
        parser.error(f"{target} already exists. Prepare a new release directory.")
    target.parent.mkdir(parents=True, exist_ok=True)
    specs = json.loads((HERE / "inputs.json").read_text())
    with tempfile.TemporaryDirectory(prefix="livecodes-download-") as downloads:
        with tempfile.TemporaryDirectory(prefix=".livecodes-stage-", dir=target.parent) as temp:
            stage = Path(temp) / "release"
            prepare(stage, Path(downloads), specs)
            stage.chmod(0o755)
            stage.rename(target)
    print(f"Prepared LiveCodes v49-p2 at {target}")


if __name__ == "__main__":
    main()
