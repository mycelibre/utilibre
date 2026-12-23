# SPDX-FileCopyrightText: 2026 Mycelibre contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Compare offline evidence for the 23 December Caddy and Wakapi builds."""
import argparse
import hashlib
import json
from pathlib import Path


BINARIES = {
    'caddy': 'd4e637c208a61bdb6ec85529be6bcfb6ae3a7d95ecb6022877409f4823626731',
    'wakapi': '118f795657afbdbd7f06db27580fc5ada6be7413926b1ab615823253bc8a3696',
}
VENDOR = Path('vendor/github.com/go-jose/go-jose/v3')
INPUTS = {
    'jwk.go': '7593d1576566ed8330ceb98c8f0d077a82e6ab2fa5801f60abd24533e1e9293b',
    'cipher/cbc_hmac.go': '9ffcf872bd9b94f81d2f5c3f2bbb6f39b6dc1a6085fabfc10335f7a88bd0874d',
    'json/scanner.go': '9bb2d25488976aa88c0284b895394d5b1d52b38500d619d17fd50d36078f6eed',
}


def checked_digest(path, expected):
    if path.is_symlink() or not path.is_file():
        raise ValueError(f'Expected a regular file at {path}')
    with path.open('rb') as stream:
        actual = hashlib.file_digest(stream, 'sha256').hexdigest()
    if actual != expected:
        raise ValueError(f'SHA-256 mismatch for {path}')
    return actual


def compare(target, tree, rebuilt, deployed):
    if target not in BINARIES:
        raise ValueError('Unknown build target')
    inputs = {name: checked_digest(tree / VENDOR / name, digest)
              for name, digest in INPUTS.items()}
    if rebuilt.samefile(deployed):
        raise ValueError('Provide a separate build output and deployment copy')
    return {
        'target': target,
        'vendorSha256': inputs,
        'rebuiltSha256': checked_digest(rebuilt, BINARIES[target]),
        'deployedSha256': checked_digest(deployed, BINARIES[target]),
        'reviewApproval': False,
        'releaseApproval': False,
    }


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('target', choices=BINARIES)
    for arg in ('tree', 'rebuilt', 'deployed'):
        parser.add_argument(arg, type=Path)
    args = parser.parse_args()
    print(json.dumps(compare(**vars(args)), sort_keys=True))
