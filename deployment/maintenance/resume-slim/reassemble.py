"""Reuse verified application blobs on the signed base without copying the large layer twice."""
import gzip
import hashlib
import io
import json
import os
from pathlib import Path
import shutil
import subprocess as sp
import sys
import tarfile
import tempfile
import time


work = Path(sys.argv[1]).resolve()
proof = json.loads((work / 'evidence/provenance.json').read_text())
base_ref = proof['distroless']
old = proof['application']
reference = 'utilibre-resume:node24-trixie-slim-20261207'
layer_type = 'application/vnd.oci.image.layer.v1.tar+gzip'
manifest_type = 'application/vnd.oci.image.manifest.v1+json'


def docker(*args):
    return sp.check_output(['docker', *args], stderr=sp.PIPE, timeout=180).decode().strip()


def content(digest):
    return sp.check_output(['ctr', '-n', 'moby', 'content', 'get', digest], timeout=30)


def image(reference):
    descriptor = json.loads(docker('image', 'inspect', '-f', '{{json .Descriptor}}', reference))
    value = json.loads(content(descriptor['digest']))
    if 'manifests' in value:
        descriptor, = (m for m in value['manifests'] if m.get('platform', {}).get('architecture') == 'amd64'
                       and m['platform']['os'] == 'linux')
        value = json.loads(content(descriptor['digest']))
    return value, json.loads(content(value['config']['digest']))


def digest(data):
    return 'sha256:' + hashlib.sha256(data).hexdigest()


def descriptor(data, kind):
    return {'mediaType': kind, 'digest': digest(data), 'size': len(data)}


def encoded(data):
    return json.dumps(data, sort_keys=True, separators=(',', ':')).encode()


def pack(tar, name, data):
    header = tarfile.TarInfo(name)
    header.size = len(data)
    header.mode = 0o644
    tar.addfile(header, io.BytesIO(data))


def name(logical):
    return 'blobs/sha256/' + logical['digest'].split(':', 1)[1]


def original_blobs(tar, descriptors):
    for layer in descriptors:
        with sp.Popen(['ctr', '-n', 'moby', 'content', 'get', layer['digest']], stdout=sp.PIPE) as stream:
            header = tarfile.TarInfo(name(layer))
            header.size, header.mode = layer['size'], 0o644
            tar.addfile(header, stream.stdout)
            assert stream.wait(timeout=45) == 0


def copy_payload(source, destination):
    destination.parent.mkdir(parents=True, exist_ok=True)
    if source.is_dir() and not source.is_symlink():
        shutil.copytree(source, destination, symlinks=True)
        for entry in destination.rglob('*'):
            previous = (source / entry.relative_to(destination)).lstat()
            os.chown(entry, previous.st_uid, previous.st_gid, follow_symlinks=False)
    else:
        shutil.copy2(source, destination, follow_symlinks=False)
    previous = source.lstat()
    os.chown(destination, previous.st_uid, previous.st_gid, follow_symlinks=False)


def assemble():
    evidence = work / 'evidence'
    if (work / 'resume-id').exists():
        sys.exit('The tested recipe already produced a candidate')
    assert base_ref.endswith('@sha256:205ca5a5517c7c6177471aa27774daa918e87e291796688877eded3b01e3f8b6')
    assert json.loads((evidence / 'cosign.json').read_text())[0]['critical']['image']['docker-manifest-digest'] == base_ref.split('@')[1]
    baseline, old_config = image(old)
    foundation, config = image(base_ref)
    paths = {
        'COPY --chown=node:node /app/migrations ./migrations # buildkit': 'migrations',
        'COPY --chown=1000:1000 node_modules/ /app/node_modules/ # buildkit': 'node_modules',
        'COPY --chown=1000:1000 apps/server/ /app/apps/server/ # buildkit': 'server',
        'COPY --chown=1000:1000 apps/web/ /app/apps/web/ # buildkit': 'web',
        'COPY --chown=1000:1000 package.json pnpm-lock.yaml pnpm-workspace.yaml /app/ # buildkit': 'manifests',
    }
    history = [h for h in old_config['history'] if not h.get('empty_layer')]
    layers, diff_ids, steps = [], [], []
    for step, layer, diff_id in zip(history, baseline['layers'], old_config['rootfs']['diff_ids'], strict=True):
        if step.get('created_by') in paths:
            layers.append(layer)
            diff_ids.append(diff_id)
            steps.append(step)
    assert len(layers) == len(paths)
    # Prepare the small overlay and stream the existing blobs to tmpfs before the disk-heavy Docker import.
    archive_dir = Path(os.environ.get('RESUME_ASSEMBLY_DIR') or (work / 'source-scratch').read_text().strip())
    assert archive_dir.parent == Path('/dev/shm') and archive_dir.is_dir()
    with tempfile.TemporaryDirectory(prefix='resume-image-', dir=archive_dir) as temp:
        scratch = Path(temp)
        filesystem = scratch / 'root'
        shutil.copytree(work / 'context/root', filesystem, symlinks=True)
        container = docker('create', '--network', 'none', '--user', '0:0', '--entrypoint', 'node',
                           '--mount', f'type=bind,src={work / "context/review"},dst=/review,readonly', old, '-e',
                           'require("/review/update-cross-spawn.cjs");require("node:fs").writeFileSync("/tmp/overlay-ready","");setInterval(()=>{},1000);')
        try:
            docker('start', container)
            inspect = json.loads(docker('inspect', container))[0]
            assert inspect['Image'] == old and inspect['State']['Running']
            source = Path('/proc') / str(inspect['State']['Pid']) / 'root'
            for attempt in range(80):
                if (source / 'tmp/overlay-ready').is_file():
                    break
                time.sleep(0.25)
            assert (source / 'tmp/overlay-ready').is_file()
            for item in ('/app/data', '/opt/yarn-v1.22.22', '/home/node', '/usr/local/lib/node_modules/corepack',
                         '/usr/local/bin/docker-entrypoint.sh'):
                copy_payload(source / item.lstrip('/'), filesystem / item.lstrip('/'))
            changes = [tuple(line.split(' ', 1)) for line in docker('diff', container).splitlines()]
            old_slot = '/app/node_modules/.pnpm/cross-spawn@7.0.6'
            new_slot = '/app/node_modules/.pnpm/cross-spawn@7.1.1'
            assert [p for status, p in changes if status == 'D'] == [old_slot]
            assert all(p in {'/review', '/app', '/tmp', '/tmp/overlay-ready'} or p.startswith('/app/') for _, p in changes)
            locks = {'/app/pnpm-lock.yaml', '/app/pnpm-workspace.yaml',
                     '/app/node_modules/.pnpm/lock.yaml', '/app/node_modules/.modules.yaml'}
            copied = [new_slot] + [path for status, path in changes if status == 'C' and
                                   (path in locks or path.endswith('/node_modules/cross-spawn'))]
            assert locks.issubset(copied) and ('A', new_slot) in changes
            for item in copied:
                copy_payload(source / item.lstrip('/'), filesystem / item.lstrip('/'))
            old_path = filesystem / old_slot.lstrip('/')
            old_path.with_name('.wh.' + old_path.name).touch(mode=0o000)
            filesystem.joinpath('app').chmod(0o755)
            raw = scratch / 'runtime.tar'
            with raw.open('wb') as stream:
                sp.run(['tar', '--sort=name', '--mtime=@1796659200', '--numeric-owner', '-cf', '-', '-C', filesystem, '.'],
                       stdout=stream, check=True, timeout=45)
            raw_bytes = raw.read_bytes()
            runtime_bytes = gzip.compress(raw_bytes, compresslevel=6, mtime=0)
            runtime_layer = descriptor(runtime_bytes, layer_type)
            layers.append(runtime_layer)
            diff_ids.append(digest(raw_bytes))
            stamp = '2026-12-07T16:00:00Z'
            steps.append({'created': stamp, 'created_by': 'Apply authenticated cross-spawn and add audited entrypoint support'})
            old_env = [v for v in old_config['config']['Env'] if not v.startswith('NODE_VERSION=')]
            new_env = [v for v in config['config']['Env'] if v.split('=', 1)[0] not in {x.split('=', 1)[0] for x in old_env}]
            new_env = [v for v in new_env if not v.startswith('NODE_VERSION=')]
            config.update({'created': stamp, 'config': {**old_config['config'], 'Env': [*old_env, *new_env, 'NODE_VERSION=24.23.0']}})
            config['rootfs']['diff_ids'].extend(diff_ids)
            config['history'].extend(steps)
            config_data = encoded(config)
            config_ref = descriptor(config_data, 'application/vnd.oci.image.config.v1+json')
            metadata = encoded({'schemaVersion': 2, 'mediaType': manifest_type, 'config': config_ref,
                                'layers': [*foundation['layers'], *layers]})
            index_ref = {**descriptor(metadata, manifest_type), 'platform': {'architecture': 'amd64', 'os': 'linux'},
                         'annotations': {'org.opencontainers.image.ref.name': reference,
                                         'io.containerd.image.name': 'docker.io/library/' + reference}}
            archive_path = scratch / 'resume.oci.tar'
            with tarfile.open(archive_path, 'w') as archive:
                pack(archive, 'oci-layout', b'{"imageLayoutVersion":"1.0.0"}')
                pack(archive, 'index.json', encoded({'schemaVersion': 2, 'manifests': [index_ref]}))
                pack(archive, name(index_ref), metadata)
                pack(archive, name(config_ref), config_data)
                pack(archive, name(runtime_layer), runtime_bytes)
                original_blobs(archive, foundation['layers'] + layers[:-1])
            offer = archive_dir / 'resume-staged.oci.tar'
            archive_path.replace(offer)
            (evidence / 'staged-oci.json').write_text(json.dumps({'archive': str(offer), 'baseline': old,
                'signedBase': base_ref, 'originalApplicationBlobs': [l['digest'] for l in layers[:-1]],
                'auditedOverlayLayer': runtime_layer['digest'], 'patchPaths': changes,
                'manifest': index_ref['digest'], 'imageReference': reference}, indent=2) + '\n')
            print(index_ref['digest'], flush=True)
        finally:
            docker('rm', '-f', container)


if __name__ == "__main__":
    assemble()
