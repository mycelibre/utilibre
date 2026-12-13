#!/bin/sh
set -eu

revision=c78dd0c133a20784b93896611bc9a79c15b11425
wiki_revision=9eaadc271940c8e57ff728d27d33a3336c34fea0
image=utilibre-microstudio:c78dd0c-20261206
deployment=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
build=$(mktemp -d)
trap 'rm -rf -- "$build"' EXIT
git init -q "$build/repository"
git -C "$build/repository" fetch -q --depth=1 https://github.com/pmgl/microstudio.git "$revision"
test "$(git -C "$build/repository" rev-parse FETCH_HEAD)" = "$revision"
mkdir "$build/context"
git -C "$build/repository" archive FETCH_HEAD | tar -xf - -C "$build/context"
git -C "$build/context" apply --check "$deployment/upstream.patch"
git -C "$build/context" apply "$deployment/upstream.patch"
git init -q "$build/wiki"
git -C "$build/wiki" fetch -q --depth=1 https://github.com/pmgl/microstudio.wiki.git "$wiki_revision"
test "$(git -C "$build/wiki" rev-parse FETCH_HEAD)" = "$wiki_revision"
mkdir "$build/context/microstudio.wiki"
git -C "$build/wiki" archive FETCH_HEAD | tar -xf - -C "$build/context/microstudio.wiki"
test -s "$build/context/microstudio.wiki/en/en-API.md"
cp "$deployment/config.json" "$build/context/config.json"
docker build --label "org.opencontainers.image.revision=$revision" \
    --tag "$image" --file "$deployment/Dockerfile" "$build/context"
