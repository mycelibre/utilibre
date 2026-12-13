#!/usr/bin/env python3
"""Export subreddit text from Arctic Shift with slow, resumable pagination."""

from __future__ import annotations

import argparse
import json
import random
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen


API = "https://arctic-shift.photon-reddit.com/api"


def request_json(endpoint, params, delay):
    for attempt in range(8):
        time.sleep(delay * random.uniform(0.85, 1.2))
        request = Request(f"{API}/{endpoint}?{urlencode(params)}",
                          headers={"User-Agent": "personal-text-export/1.0"})
        try:
            with urlopen(request, timeout=90) as response:
                result = json.load(response)
            if result.get("error"):
                raise RuntimeError(result["error"])
            return result.get("data") or []
        except HTTPError as exc:
            if exc.code != 429 and exc.code < 500:
                raise
            reset = float(exc.headers.get("X-RateLimit-Reset", 0) or 0)
            wait = max(reset, min(300, 10 * 2 ** attempt))
        except (URLError, TimeoutError, RuntimeError):
            wait = min(300, 10 * 2 ** attempt)
        time.sleep(wait * random.uniform(0.9, 1.15))
    raise RuntimeError(f"failed after retries: {endpoint}")


def read_ids(path):
    ids = set()
    if path.exists():
        with path.open(encoding="utf-8") as handle:
            for line in handle:
                if line.strip():
                    ids.add(json.loads(line)["id"])
    return ids


def collect(kind, subreddit, start, end, output, state, delay):
    path = output / f"{kind}.jsonl"
    known = read_ids(path)
    cursor = int(state.get(kind, start))
    fields = ("id,author,created_utc,score,title,selftext,num_comments,url" if kind == "posts"
              else "id,link_id,parent_id,author,created_utc,score,body")
    while cursor < end:
        rows = request_json(f"{kind}/search", {
            "subreddit": subreddit, "after": cursor, "before": end,
            "sort": "asc", "limit": "auto", "fields": fields,
        }, delay)
        if not rows:
            cursor = end
            state[kind] = cursor
            (output / "state.json").write_text(json.dumps(state, indent=2) + "\n")
            break
        fresh = [row for row in rows if row.get("id") not in known]
        with path.open("a", encoding="utf-8") as handle:
            for row in fresh:
                handle.write(json.dumps(row, ensure_ascii=False) + "\n")
                known.add(row["id"])
        newest = max(int(row["created_utc"]) for row in rows)
        cursor = newest if newest > cursor else cursor + 1
        state[kind] = cursor
        (output / "state.json").write_text(json.dumps(state, indent=2) + "\n")
        stamp = datetime.fromtimestamp(cursor, timezone.utc).date()
        print(f"{kind}: records={len(known)} cursor={stamp} batch={len(rows)}", flush=True)
    return len(known)


def combine(output):
    posts = {}
    with (output / "posts.jsonl").open(encoding="utf-8") as handle:
        for line in handle:
            post = json.loads(line)
            post["comments"] = []
            posts[post["id"]] = post
    orphaned = 0
    with (output / "comments.jsonl").open(encoding="utf-8") as handle:
        for line in handle:
            comment = json.loads(line)
            link_id = comment.get("link_id", "").removeprefix("t3_")
            if link_id in posts:
                posts[link_id]["comments"].append(comment)
            else:
                orphaned += 1
    with (output / "threads.jsonl").open("w", encoding="utf-8") as handle:
        for post in sorted(posts.values(), key=lambda item: item["created_utc"]):
            post["comments"].sort(key=lambda item: item["created_utc"])
            handle.write(json.dumps(post, ensure_ascii=False) + "\n")
    return len(posts), sum(len(p["comments"]) for p in posts.values()), orphaned


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--subreddit", default="guatemala")
    parser.add_argument("--since", default="2023-01-01")
    parser.add_argument("--delay", type=float, default=1.5)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    start = int(datetime.fromisoformat(args.since).replace(tzinfo=timezone.utc).timestamp())
    end = int((datetime.now(timezone.utc) + timedelta(days=1)).timestamp())
    state_path = args.output / "state.json"
    state = json.loads(state_path.read_text()) if state_path.exists() else {}
    post_count = collect("posts", args.subreddit, start, end, args.output, state, args.delay)
    comment_count = collect("comments", args.subreddit, start, end, args.output, state, args.delay)
    threads, attached, orphaned = combine(args.output)
    manifest = {
        "subreddit": args.subreddit,
        "since": args.since,
        "through_utc": datetime.now(timezone.utc).isoformat(),
        "source": "Arctic Shift historical index",
        "posts": post_count,
        "comments": comment_count,
        "threads_written": threads,
        "comments_attached": attached,
        "orphan_comments": orphaned,
        "limitations": [
            "Completeness depends on Arctic Shift's capture coverage.",
            "Scores and text reflect the archive snapshot, not necessarily current Reddit state.",
            "Media files were not downloaded.",
        ],
    }
    (args.output / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(manifest, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
