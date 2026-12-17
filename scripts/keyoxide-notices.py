"""Review the retained Keyoxide offer and optionally stage a notice supplement offline."""
import argparse
from collections import Counter
import gzip
import hashlib
import io
import json
import os
from pathlib import Path
import re
import shutil
import tarfile
import tempfile

SOURCE = "a2bb25a44b2f17ef6485827ada57f8eaa7e14cdc115fa4cbea8a00227c54ba77"
LOCK = "f7e6a34f4d3b91013be72a768549d314f651cc2b1c6f104eb6e6237627636e42"
# The upstream monorepo license at 2f4a6920659f19308b48ce143936e83381e3fcba.
XMPP = "ffb9642e88ebdc59b30ac3190a57437d1370bc31b5c3fafc8605eb2b573179a9"
ROOT = Path(__file__).resolve().parents[1]
EVIDENCE = "b8202f4b094f930fd03195bd26c000cd69b24c85aa36fab94321ff8d65ff2bae"
MIT = "b05785f9f18e6716bab63424b11454513b9943a222595b70411009202fc592b5"
APACHE = "cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30"
NOTICE = "source/SUPPLEMENTAL-NOTICES.txt"
SCRATCH = Path("/var/tmp/codex")


def require(condition):
    if not condition:
        raise ValueError("Unexpected Keyoxide input. Review this revision separately.")


def verified(path, digest):
    raw = (ROOT / path).read_bytes()
    require(hashlib.sha256(raw).hexdigest() == digest)
    return raw


def supplement(name, manifest, meta, evidence):
    item = evidence.pop(name)
    require(item['version'] == manifest['version'] == meta['version'])
    require(item['integrity'] == meta['integrity'])
    require(item['license'] == manifest['license'] == meta.get('license', manifest['license']))
    require(item['license'] in {'MIT', 'MIT OR Apache-2.0', 'Apache-2.0', '(Apache-2.0 AND MIT)'})
    return item


def report(archive, output=None):
    evidence = json.loads(verified('deployment/keyoxide/notice-evidence.json', EVIDENCE))
    require(len(evidence) == 22)
    sections = ['Supplementary notices for the Utilibre Keyoxide 5.1.0 evaluation',
                'Keep the original grants, authors and notices in the archive. '
                'Package credits identify sources. They do not assign ownership. '
                'The terms below correspond to the licenses declared by the packages.']
    with archive.open("rb") as stream:
        require(hashlib.file_digest(stream, "sha256").hexdigest() == SOURCE)
        stream.seek(0)
        files = {}
        with tarfile.open(fileobj=stream, mode="r|gz") as tar:
            for item in tar:
                if not item.isfile() or not item.name.startswith("app/"):
                    continue
                path = Path(item.name[4:])
                if path.name != "package.json" and str(path) not in (
                        "package-lock.json", "node_modules/@types/json5/index.d.ts") and not (
                        path.name.lower().startswith(("license", "licence", "notice", "copying", "readme"))):
                    continue
                require(item.size <= 2**21 and path not in files)
                files[path] = tar.extractfile(item).read()
    raw = files[Path("package-lock.json")]
    require(hashlib.sha256(raw).hexdigest() == LOCK)
    lock = json.loads(raw)["packages"]
    notice_files = {}
    for p in sorted(files):
        if p.name.lower().startswith(("license", "licence", "notice", "copying")):
            notice_files.setdefault(p.parent, p)
    counts, review = Counter(unresolved=0), []
    for path, meta in sorted(lock.items()):
        if not path:
            continue
        folder = Path(path)
        if folder / "package.json" not in files:
            require(meta.get("optional"))
            counts["omittedOptional"] += 1
            continue
        manifest = json.loads(files[folder / "package.json"])
        require(manifest["version"] == meta["version"])
        name = manifest["name"]
        declaration = manifest.get("license")
        local = notice_files.get(folder)
        status = "localFile" if local else "unresolved"
        if not local and name.startswith("@xmpp/"):
            require(manifest["version"] == "0.13.1" and declaration == "ISC"
                    and manifest["repository"] == "github:xmppjs/xmpp.js")
            local = Path("node_modules/@xmpp/jid/LICENSE")
            require(hashlib.sha256(files[local]).hexdigest() == XMPP)
            status = "sharedXmppNotice"
        if not local:
            for p, text in files.items():
                if p.parent == folder and p.name.lower().startswith("readme") and re.search(
                        rb"permission is hereby granted|redistribution and use", text, re.I):
                    local, status = p, "readmeGrant"
                    break
        if status == 'unresolved':
            require(path == 'node_modules/' + name and name in evidence)
            item = supplement(name, manifest, meta, evidence)
            ref = item['evidence']
            if not ref.startswith('https://'):
                require(folder / ref in files)
                ref = 'app/' + path + '/' + ref
            sections.append('\n'.join([f"{name} {item['version']} ({declaration})",
                                       item['credit'], ref, item.get('componentNotice', ''),
                                       item.get('dataSource', '')]).rstrip())
            if 'dataTerms' in item:
                sections.append('\n'.join(item['dataTerms']))
            status, local = 'supplement', NOTICE
        counts[status] += 1
        if status != "localFile" or not declaration:
            review.append(dict(path=path, version=meta["version"], declared=declaration,
                               dev=bool(meta.get("dev")), status=status,
                               evidence=str(local) if local else None))
    require(not evidence and sum(counts.values()) == 877)
    require(counts == Counter(localFile=819, omittedOptional=7, sharedXmppNotice=24,
                              readmeGrant=5, supplement=22))
    mit = verified("LICENSES/MIT.txt", MIT).decode()
    sections.extend(['MIT License\n\n' + mit[mit.index('Permission is hereby granted'):],
                     verified("LICENSES/Apache-2.0.txt", APACHE).decode()])
    notice = ('\n\n'.join(sections) + '\n').encode()
    result = dict(archive=SOURCE, lock=LOCK, counts=counts, review=review, publicationApproved=False,
                  originalMissingStandalone=51, reviewedEvidence=EVIDENCE,
                  supplementSha256=hashlib.sha256(notice).hexdigest(), staged=False)
    if output is not None:
        result['candidateSha256'] = stage(archive, output, notice)
        result['staged'] = True
    return result


def stage(archive, output, notice):
    # Append to a copy. Preserve the original tar records, including any links.
    require(os.geteuid() != 0 and output.is_absolute() and output == output.resolve())
    require(output.is_relative_to(SCRATCH) and not output.exists())
    output.mkdir(mode=0o700)
    with tempfile.TemporaryDirectory(dir=output) as temp:
        raw = Path(temp) / 'offer.tar'
        with archive.open('rb') as f, raw.open('xb') as copy:
            require(hashlib.file_digest(f, 'sha256').hexdigest() == SOURCE)
            f.seek(0)
            with gzip.GzipFile(fileobj=f) as stream:
                shutil.copyfileobj(stream, copy)
        with tarfile.open(raw, 'a') as tar:
            require(NOTICE not in tar.getnames())
            entry = tarfile.TarInfo(NOTICE)
            entry.size = len(notice)
            tar.addfile(entry, io.BytesIO(notice))
        target = output / 'utilibre-source.tar.gz'
        with target.open('xb') as f, raw.open('rb') as stream:
            with gzip.GzipFile(filename='', fileobj=f, mode='wb', compresslevel=1, mtime=0) as zipped:
                shutil.copyfileobj(stream, zipped)
        with tarfile.open(target, 'r:gz') as tar:
            require(tar.extractfile(NOTICE).read() == notice)
        (output / 'SUPPLEMENTAL-NOTICES.txt').write_bytes(notice)
        with target.open('rb') as f:
            return hashlib.file_digest(f, 'sha256').hexdigest()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    parser.add_argument('--stage', type=Path, help='New private directory under /var/tmp/codex')
    args = parser.parse_args()
    print(json.dumps(report(args.archive, args.stage), indent=2, sort_keys=True))
