#!/usr/bin/env python3
"""Measure downtime from the user's side: a steady stream of GET /api/whoami.

  downtime.py run BASE_URL --out requests.csv [--rate 5] [--timeout 2]
        until it gets SIGTERM or SIGINT; one CSV line per request
  downtime.py report requests.csv
        totals, failures and the estimated downtime

Requests start on a fixed schedule and don't wait for each other, so a slow
answer doesn't lower the rate. Anything but a 200, a refused connection and a
timeout all count as failures. Keep the rate under Nginx's 10 per second.
"""
import argparse
import csv
import json
import signal
import sys
import threading
import time
import urllib.error
import urllib.request


def run(args):
    stop = threading.Event()
    for sig in (signal.SIGTERM, signal.SIGINT):
        signal.signal(sig, lambda *_: stop.set())
    rows, lock, threads = [], threading.Lock(), []

    def send():
        sent, clock = time.time(), time.monotonic()
        version = ""
        try:
            with urllib.request.urlopen(args.base + "/api/whoami", timeout=args.timeout) as response:
                result, version = str(response.status), json.load(response)["version"][:7]
        except urllib.error.HTTPError as error:
            result = str(error.code)
        except OSError as error:
            reason = getattr(error, "reason", error)
            result = "timeout" if isinstance(reason, TimeoutError) else type(reason).__name__
        except ValueError:
            result = "bad answer"
        with lock:
            rows.append((f"{sent:.3f}", result, f"{(time.monotonic() - clock) * 1000:.0f}", version))

    start, n = time.monotonic(), 0
    while not stop.is_set():
        thread = threading.Thread(target=send)
        thread.start()
        threads.append(thread)
        n += 1
        stop.wait(max(0, start + n / args.rate - time.monotonic()))
    for thread in threads:
        thread.join()
    with open(args.out, "w", newline="") as file:
        file.write(f"# rate={args.rate}/s timeout={args.timeout}s\n")
        writer = csv.writer(file)
        writer.writerow(["sent_at", "result", "duration_ms", "version"])
        writer.writerows(sorted(rows))


def report(args):
    with open(args.csv) as file:
        lines = [line for line in file if not line.startswith("#")]
    rows = [dict(r, t=float(r["sent_at"])) for r in csv.DictReader(lines)]
    failed = [r for r in rows if r["result"] != "200"]
    length = rows[-1]["t"] - rows[0]["t"]
    kinds = {}
    for r in failed:
        kinds[r["result"]] = kinds.get(r["result"], 0) + 1
    print("| Measurement | Value |\n|---|---|")
    print(f"| Requests | {len(rows)} in {length:.1f} s ({(len(rows) - 1) / length:.1f} per second) |")
    print(f"| Failed | {len(failed)} ({100 * len(failed) / len(rows):.1f}%) {kinds or ''} |")
    versions = [r["version"] for r in rows if r["version"]]
    print(f"| Versions seen, in order | {' then '.join(dict.fromkeys(versions))} |")
    if not failed:
        print(f"| Estimated downtime | none seen; anything shorter than {length / (len(rows) - 1):.1f} s could be missed |")
        return
    first, last = failed[0]["t"], failed[-1]["t"]
    before = [r["t"] for r in rows if r["t"] < first and r["result"] == "200"]
    after = [r["t"] for r in rows if r["t"] > last and r["result"] == "200"]
    if not after:
        print("| Estimated downtime | still failing at the end |")
        return
    print(f"| Estimated downtime | {after[0] - first:.1f} s, from the first failed request to the first good one after the last failure |")
    if before:
        print(f"| Upper bound | {after[0] - before[-1]:.1f} s, from the last good request before it |")
    good = sum(1 for r in rows if first < r["t"] < last and r["result"] == "200")
    print(f"| Good answers inside that window | {good} |")


parser = argparse.ArgumentParser()
commands = parser.add_subparsers(required=True)
p = commands.add_parser("run")
p.add_argument("base")
p.add_argument("--out", required=True)
p.add_argument("--rate", type=float, default=5)
p.add_argument("--timeout", type=float, default=2)
p.set_defaults(run=run)
p = commands.add_parser("report")
p.add_argument("csv")
p.set_defaults(run=report)
arguments = parser.parse_args()
sys.exit(arguments.run(arguments))
