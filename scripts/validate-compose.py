#!/usr/bin/env python3
"""Validate every Compose file without contacting Docker.

Checks YAML structure, duplicate keys, moving image tags and privileged mode.
Host networking is reported as a warning because TURN and Galene need it.
"""
import os
import re
import sys

try:
    import yaml
except ImportError:
    print("validate-compose: PyYAML is required (python3 -m pip install pyyaml)", file=sys.stderr)
    sys.exit(2)


class ComposeLoader(yaml.SafeLoader):
    pass


def construct_override(loader, node):
    if isinstance(node, yaml.MappingNode):
        return loader.construct_mapping(node, deep=True)
    if isinstance(node, yaml.SequenceNode):
        return loader.construct_sequence(node, deep=True)
    return loader.construct_scalar(node)


def construct_mapping(loader, node, deep=False):
    seen = set()
    for key_node, _ in node.value:
        if key_node.tag == "tag:yaml.org,2002:merge":
            continue
        key = loader.construct_object(key_node, deep=deep)
        if key in seen:
            raise yaml.constructor.ConstructorError(
                "while constructing a mapping",
                node.start_mark,
                f"found duplicate key {key!r}",
                key_node.start_mark,
            )
        seen.add(key)
    loader.flatten_mapping(node)
    mapping = {}
    for key_node, value_node in node.value:
        mapping[loader.construct_object(key_node, deep=deep)] = loader.construct_object(
            value_node, deep=deep
        )
    return mapping


ComposeLoader.add_constructor("!override", construct_override)
ComposeLoader.add_constructor("!reset", construct_override)
ComposeLoader.construct_mapping = construct_mapping

SKIP_DIRECTORIES = {"node_modules", ".git", "dist", "server-built", "__pycache__"}


def compose_files(root):
    found = []
    for directory, children, names in os.walk(root):
        children[:] = [name for name in children if name not in SKIP_DIRECTORIES]
        for name in names:
            if name in ("compose.yaml", "compose.yml") or (
                name.startswith("compose.") and name.endswith((".yaml", ".yml"))
            ):
                found.append(os.path.relpath(os.path.join(directory, name), root))
    return sorted(found)


def image_problem(image):
    if not isinstance(image, str):
        return "image is not a string"
    if "${" in image:
        return None
    if "@" in image:
        digest = image.split("@", 1)[1]
        if re.fullmatch(r"sha256:[0-9a-f]{64}", digest):
            return None
        return "has a malformed digest"
    last = image.rsplit("/", 1)[-1]
    if last == "latest":
        return "uses the moving ':latest' tag"
    if ":" not in last:
        return "has no tag or digest (implicit ':latest')"
    return None


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    problems = []
    warnings = []
    files = compose_files(root)
    services = 0

    for relative in files:
        try:
            with open(os.path.join(root, relative), encoding="utf-8") as handle:
                document = yaml.load(handle, Loader=ComposeLoader)
        except Exception as error:  # noqa: BLE001 - report every parse failure
            problems.append(f"{relative}: {str(error).splitlines()[0]}")
            continue
        if not isinstance(document, dict):
            problems.append(f"{relative}: top level is not a mapping")
            continue
        declared = document.get("services")
        if not isinstance(declared, dict) or not declared:
            problems.append(f"{relative}: missing or empty 'services' mapping")
            continue
        for name, service in declared.items():
            services += 1
            if not isinstance(service, dict):
                problems.append(f"{relative}: service {name!r} is not a mapping")
                continue
            if service.get("privileged") is True:
                problems.append(f"{relative}: service {name!r} is privileged")
            if service.get("network_mode") == "host":
                warnings.append(f"{relative}: service {name!r} uses host networking")
            if "image" in service:
                issue = image_problem(service["image"])
                if issue:
                    problems.append(f"{relative}: service {name!r} {issue}")
            elif "build" not in service:
                warnings.append(f"{relative}: service {name!r} has neither image nor build (overlay?)")

    for warning in warnings:
        print(f"warning: {warning}")
    for problem in problems:
        print(f"error: {problem}")
    print(
        f"compose: {len(files)} files, {services} services, "
        f"{len(problems)} errors, {len(warnings)} warnings"
    )
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
