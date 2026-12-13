#!/usr/bin/env python3
"""Conservatively export text threads from a Redlib subreddit.

Uses only Python's standard library, fetches sequentially, sleeps between
requests, retries transient failures, and writes each completed thread as one
JSONL record so an interrupted run can be resumed.
"""

from __future__ import annotations

import argparse
import html
import json
import random
import re
import sys
import time
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urljoin
from urllib.request import Request, urlopen


class Node:
    def __init__(self, tag="", attrs=None, parent=None):
        self.tag = tag
        self.attrs = dict(attrs or [])
        self.parent = parent
        self.children = []

    def classes(self):
        return set(self.attrs.get("class", "").split())

    def text(self):
        return re.sub(r"\s+", " ", "".join(
            c.text() if isinstance(c, Node) else c for c in self.children
        )).strip()

    def descendants(self):
        for child in self.children:
            if isinstance(child, Node):
                yield child
                yield from child.descendants()

    def first(self, *, tag=None, cls=None, href_re=None):
        for node in self.descendants():
            if tag and node.tag != tag:
                continue
            if cls and cls not in node.classes():
                continue
            if href_re and not re.search(href_re, node.attrs.get("href", "")):
                continue
            return node
        return None


class TreeParser(HTMLParser):
    VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input",
            "link", "meta", "param", "source", "track", "wbr"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node("document")
        self.stack = [self.root]

    def handle_starttag(self, tag, attrs):
        node = Node(tag, attrs, self.stack[-1])
        self.stack[-1].children.append(node)
        if tag not in self.VOID:
            self.stack.append(node)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in self.VOID:
            self.stack.pop()

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, 0, -1):
            if self.stack[i].tag == tag:
                del self.stack[i:]
                return

    def handle_data(self, data):
        self.stack[-1].children.append(data)


def parse(source):
    parser = TreeParser()
    parser.feed(source)
    return parser.root


def iso_date(raw):
    if not raw:
        return None
    try:
        dt = datetime.strptime(raw, "%b %d %Y, %H:%M:%S UTC")
        return dt.replace(tzinfo=timezone.utc).isoformat().replace("+00:00", "Z")
    except ValueError:
        return raw


def fetch(base, path, delay, attempts=6):
    url = urljoin(base.rstrip("/") + "/", path.lstrip("/"))
    url = quote(url, safe=":/?&=%#[]")
    for attempt in range(attempts):
        if delay:
            time.sleep(delay * random.uniform(0.85, 1.25))
        try:
            req = Request(url, headers={"User-Agent": "local-text-archiver/1.0"})
            with urlopen(req, timeout=45) as response:
                return response.read().decode("utf-8", "replace")
        except HTTPError as exc:
            if exc.code not in (429, 500, 502, 503, 504) or attempt == attempts - 1:
                raise
        except URLError:
            if attempt == attempts - 1:
                raise
        wait = min(300, 10 * (2 ** attempt)) * random.uniform(0.8, 1.2)
        print(f"temporary failure; backing off {wait:.0f}s", file=sys.stderr, flush=True)
        time.sleep(wait)
    raise RuntimeError("unreachable")


def attr_text(node, cls, attr=None):
    found = node.first(cls=cls)
    if not found:
        return None
    return found.attrs.get(attr) if attr else found.text()


def parse_post(node):
    link = node.first(tag="a", href_re=r"/comments/[a-z0-9]+/")
    if not link:
        return None
    path = html.unescape(link.attrs["href"])
    match = re.search(r"/comments/([a-z0-9]+)/", path)
    created = node.first(cls="created")
    score = node.first(cls="post_score")
    body = node.first(cls="post_body")
    return {
        "id": match.group(1) if match else node.attrs.get("id"),
        "path": path,
        "title": link.text(),
        "author": attr_text(node, "post_author"),
        "created_utc": iso_date(created.attrs.get("title")) if created else None,
        "score": score.attrs.get("title") if score else None,
        "body": body.text() if body else "",
    }


def listing(source):
    root = parse(source)
    posts = []
    for node in root.descendants():
        if node.tag == "div" and "post" in node.classes():
            post = parse_post(node)
            if post:
                posts.append(post)
    next_path = None
    for node in root.descendants():
        if node.tag == "a" and node.text().strip().upper() == "NEXT":
            next_path = html.unescape(node.attrs.get("href", ""))
            break
    return posts, next_path


def thread(source, seed):
    root = parse(source)
    top_post = None
    for node in root.descendants():
        if node.tag == "div" and "post" in node.classes():
            top_post = parse_post(node)
            if top_post:
                break
    result = dict(seed)
    if top_post:
        result.update({k: v for k, v in top_post.items() if v not in (None, "")})
    comments = []
    for node in root.descendants():
        if node.tag != "div" or "comment" not in node.classes():
            continue
        created = node.first(cls="created")
        score = node.first(cls="comment_score")
        body = node.first(cls="comment_body")
        comments.append({
            "id": node.attrs.get("id"),
            "author": attr_text(node, "comment_author"),
            "created_utc": iso_date(created.attrs.get("title")) if created else None,
            "score": score.attrs.get("title") if score else None,
            "body": body.text() if body else "",
        })
    result["comments"] = comments
    return result


def load_jsonl(path):
    rows = []
    if path.exists():
        with path.open(encoding="utf-8") as handle:
            for line in handle:
                if line.strip():
                    rows.append(json.loads(line))
    return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", required=True)
    ap.add_argument("--subreddit", default="guatemala")
    ap.add_argument("--since", default="2023-01-01")
    ap.add_argument("--delay", type=float, default=2.5)
    ap.add_argument("--output", type=Path, required=True)
    args = ap.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    index_path = args.output / "discovered.jsonl"
    threads_path = args.output / "threads.jsonl"
    since = datetime.fromisoformat(args.since).replace(tzinfo=timezone.utc)

    known = {row["id"]: row for row in load_jsonl(index_path)}
    path = f"/r/{args.subreddit}/new"
    pages = 0
    seen_cursors = set()
    reached_cutoff = False
    while path and path not in seen_cursors:
        seen_cursors.add(path)
        source = fetch(args.base, path, args.delay)
        posts, next_path = listing(source)
        pages += 1
        new_rows = [p for p in posts if p["id"] not in known]
        if new_rows:
            with index_path.open("a", encoding="utf-8") as handle:
                for post in new_rows:
                    handle.write(json.dumps(post, ensure_ascii=False) + "\n")
                    known[post["id"]] = post
        dates = [datetime.fromisoformat(p["created_utc"].replace("Z", "+00:00"))
                 for p in posts if p.get("created_utc")]
        oldest = min(dates) if dates else None
        print(f"discovery page={pages} posts={len(known)} oldest={oldest}", flush=True)
        if oldest and oldest < since:
            reached_cutoff = True
            break
        path = f"/r/{args.subreddit}/new{next_path}" if next_path and next_path.startswith("?") else next_path

    eligible = [p for p in known.values() if p.get("created_utc") and
                datetime.fromisoformat(p["created_utc"].replace("Z", "+00:00")) >= since]
    completed = {row["id"] for row in load_jsonl(threads_path)}
    print(f"fetching threads eligible={len(eligible)} already_done={len(completed)}", flush=True)
    for number, post in enumerate(sorted(eligible, key=lambda p: p["created_utc"]), 1):
        if post["id"] in completed:
            continue
        record = thread(fetch(args.base, post["path"], args.delay), post)
        with threads_path.open("a", encoding="utf-8") as handle:
            handle.write(json.dumps(record, ensure_ascii=False) + "\n")
        completed.add(post["id"])
        print(f"thread {number}/{len(eligible)} id={post['id']} comments={len(record['comments'])}", flush=True)

    manifest = {
        "subreddit": args.subreddit,
        "requested_since": args.since,
        "generated_utc": datetime.now(timezone.utc).isoformat(),
        "discovered": len(known),
        "exported": len(completed),
        "reached_requested_cutoff": reached_cutoff,
        "coverage_note": ("Reached the requested date in Reddit's listing." if reached_cutoff else
                          "Reddit stopped providing listing cursors before the requested date; export is not exhaustive."),
    }
    (args.output / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(manifest, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
