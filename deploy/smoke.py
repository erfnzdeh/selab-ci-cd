#!/usr/bin/env python3
"""Checks after a deployment, used by deploy.sh for the new version and for a rollback.

  docker compose ps -q backend | smoke.py ready --replicas 3 --timeout 120
  smoke.py check BASE_URL --version SHA --replicas 3 --marker FILE

"check" goes through Nginx like a user. With no marker file (first
deployment) it creates a record; later it must find that same record again.
"""
import argparse
import collections
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request

INSTRUCTOR = "دکتر رضایی"


def fail(message):
    print(f"  FAIL  {message}", flush=True)
    sys.exit(1)


def ready(args):
    """Every instance must be healthy before the deadline; goes on as soon as they are."""
    ids = sys.stdin.read().split()
    if len(ids) != args.replicas:
        fail(f"{len(ids)} backend containers, expected {args.replicas}")
    start = time.monotonic()
    while True:
        out = subprocess.run(
            ["docker", "inspect", "-f", "{{.State.Health.Status}} {{.RestartCount}}", *ids],
            capture_output=True, text=True, check=True).stdout.split("\n")
        states = [line.split() for line in out if line]
        waited = time.monotonic() - start
        print(f"  {waited:5.1f} s  " + "  ".join(f"{s} (restarts: {r})" for s, r in states), flush=True)
        if all(s == "healthy" for s, _ in states):
            print(f"  ok    {args.replicas} instances healthy after {waited:.1f} s", flush=True)
            return
        if waited > args.timeout:
            fail(f"not every instance was healthy within {args.timeout} s")
        time.sleep(3)


def call(base, path, user=None, body=None):
    headers = {"Content-Type": "application/json"}
    if user:
        headers["X-Demo-User-Id"] = str(user)
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(base + path, data=data, headers=headers)
    with urllib.request.urlopen(request, timeout=5) as response:
        return response.status, json.load(response)


def check(args):
    # Nginx has just (re)started and looks the backends up again: allow it a few seconds.
    deadline = time.monotonic() + 20
    while True:
        try:
            call(args.base, "/api/whoami")
            break
        except OSError as error:
            if time.monotonic() > deadline:
                fail(f"no answer through Nginx: {error}")
            time.sleep(1)

    seen = collections.Counter()
    for _ in range(args.replicas * 4):
        try:
            status, who = call(args.base, "/api/whoami")
        except OSError as error:
            fail(f"GET /api/whoami: {error}")
        if status != 200 or who["version"] != args.version:
            fail(f"GET /api/whoami: status {status}, version {who['version']}, expected {args.version}")
        seen[who["instance"]] += 1
        time.sleep(0.3)  # stay under the 10 r/s limit, next to the downtime probe
    print(f"  ok    /api/whoami: 200, version {args.version}, answers per instance {dict(seen)}", flush=True)
    if len(seen) != args.replicas:
        fail(f"{len(seen)} instances answered, expected {args.replicas}")

    try:
        user = next(u["id"] for u in call(args.base, "/api/users")[1] if u["fullName"] == INSTRUCTOR)
        if os.path.exists(args.marker):
            with open(args.marker, encoding="utf-8") as file:
                expected = json.load(file)
            source = f"written by {expected['writtenBy'][:7]}"
        else:
            code = f"DEPLOY{int(time.time())}"
            expected = {"code": code, "title": f"Deployment check {code}", "writtenBy": args.version}
            expected["id"] = call(args.base, "/api/courses", user,
                                  {"code": code, "title": expected["title"]})[1]["id"]
            source = "just created"
        found = call(args.base, f"/api/courses/{expected['id']}", user)[1]
    except (OSError, StopIteration) as error:
        fail(f"test record: {error!r}")
    if (found["code"], found["title"]) != (expected["code"], expected["title"]):
        fail(f"test record {expected['id']} is {found}, expected {expected}")
    print(f"  ok    course {found['id']} ({found['code']}, {source}) read back unchanged", flush=True)
    with open(args.marker, "w", encoding="utf-8") as file:
        json.dump(expected, file)


parser = argparse.ArgumentParser()
commands = parser.add_subparsers(required=True)
p = commands.add_parser("ready")
p.add_argument("--replicas", type=int, required=True)
p.add_argument("--timeout", type=float, required=True)
p.set_defaults(run=ready)
p = commands.add_parser("check")
p.add_argument("base")
p.add_argument("--version", required=True)
p.add_argument("--replicas", type=int, required=True)
p.add_argument("--marker", required=True)
p.set_defaults(run=check)
arguments = parser.parse_args()
arguments.run(arguments)
