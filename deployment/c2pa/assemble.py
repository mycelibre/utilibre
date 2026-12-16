"""Assemble only the reviewed browser files for /credentials/."""
import json
from pathlib import Path
import re
import shutil
import sys


def notices(project):
    texts = [
        """Utilibre adaptation of Verify
Copyright 2021-2024 Adobe, Copyright 2025-2026 The C2PA Contributors
https://github.com/contentauth/verify-site/tree/a09c33de417c4ed8f6ab4c621f0f802168dc910f

Modified for local embedded credentials, pinned trust lists, native locales,
offline worker, Utilibre paths and privacy. Source changes in deployment/c2pa.
The browser SDK @contentauth/c2pa-web includes the MIT-licensed JS worker and
WebAssembly package. Rust SDK c2pa 0.85.2 is available under Apache-2.0 or MIT.
https://github.com/contentauth/c2pa-rs
Public anchors supplied by https://github.com/c2pa-org/conformance-public""",
        (project / "LICENSE-APACHE").read_text(),
    ]
    packages = {}
    for module in json.loads((project / "bundle.json").read_text()):
        if "/node_modules/" not in module:
            continue
        parent, sub = module.strip("\0").rsplit("/node_modules/", 1)
        name = re.match(r"^(?:@[^/]+/)?[^/]+", sub)[0]
        directory = Path(parent, "node_modules", name).resolve()
        if not directory.is_relative_to(project / "node_modules"):
            raise ValueError("Unexpected module path")
        meta = json.loads((directory / "package.json").read_text())
        license_id = meta.get("license")
        if name == "svelte-css-vars" and (directory / "LICENSE.md").read_text().startswith("The MIT License"):
            license_id = "MIT"
        if license_id not in {"MIT", "ISC", "Apache-2.0", "BSD-3-Clause",
                              "Apache-2.0 WITH LLVM-exception", "(MPL-2.0 OR Apache-2.0)"}:
            raise ValueError(f"Review license for {name}")
        docs = [file.read_text() for file in sorted(directory.iterdir())
                if file.is_file() and re.fullmatch(r"(licen[sc]e|notice|copying)(\..*)?", file.name, re.I)]
        if not docs:
            # Three pinned packages declare an SPDX identifier and author, but omit a license file.
            if name in {"highgain", "ts-deepmerge"} and license_id == "ISC":
                author = {"highgain": "Eli Mensch", "ts-deepmerge": "Raice Hannay"}[name]
                docs = [f"""Copyright (c) {author}

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE."""]
            elif name == "svelte-modals" and license_id == "MIT":
                _, permission = (project / "node_modules/svelte/LICENSE.md").read_text().split("\n", 1)
                docs = ["Copyright (c) Matt Jennings\n" + permission]
            else:
                raise ValueError(f"Missing notice for {name}")
        packages[f"{name} {meta['version']} ({license_id})"] = "\n".join(docs)
    if "@contentauth/c2pa-web 0.11.0 (MIT)" not in packages:
        raise ValueError("Missing pinned SDK")
    print(f"{len(packages)} browser packages")
    return "\n\n".join([*texts, *(f"--- {key}\n\n{packages[key]}" for key in sorted(packages))])


project = Path(sys.argv[1]).resolve()
source = project / "dist"
output = Path(sys.argv[2])
output.mkdir()
for name in ["favicon.png", "c2pa.wasm", "c2pa-worker.js", "trust/anchors.pem",
             "trust/allowed.pem", "trust/C2PA-TRUST-LIST.pem", "trust/C2PA-TSA-TRUST-LIST.pem"]:
    (output / name).parent.mkdir(exist_ok=True)
    shutil.copyfile(source / name, output / name)
for path in (source / "_app").rglob("*"):
    if path.is_symlink() or (path.is_file() and path.suffix not in {".js", ".css", ".svg", ".json"}):
        raise ValueError(f"Unexpected asset {path.name}")
shutil.copytree(source / "_app", output / "_app")

# Avoid CSP exceptions for inline scripts. Keep the synchronous bootstrap order.
html = (source / "index.html").read_text()
scripts = re.findall(r'<script(?: type="text/javascript")?>(.*?)</script>', html, flags=re.S)
if len(scripts) != 2 or "window.siteConfig" not in scripts[0] or "kit.start" not in scripts[1]:
    raise ValueError("Unexpected SvelteKit bootstrap")
for name, body in zip(["config.js", "start.js"], scripts):
    (output / name).write_text(body.strip() + "\n")
    html = re.sub(r'<script(?: type="text/javascript")?>' + re.escape(body) + r"</script>",
                  f'<script src="/credentials/{name}"></script>', html)
(output / "index.html").write_text(html)
(output / "LICENSES.txt").write_text(notices(project) + "\n")
