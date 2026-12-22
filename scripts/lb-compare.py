#!/usr/bin/env python3
"""Send the same mix of fast and slow requests to one Nginx and show who answered.

Usage: scripts/lb-compare.py BASE_URL [--n 80] [--rate 9] [--slow-share 0.3] [--slow-ms 3000] [--seed 1]

Requests leave on a fixed clock (rate per second, under the 10 r/s limit) and
don't wait for earlier answers, like independent users. The seed fixes which
requests are slow, so two runs with the same seed send the same sequence.
"""
import argparse, collections, json, random, statistics, threading, time, urllib.error, urllib.request

a = argparse.ArgumentParser()
a.add_argument("base")
a.add_argument("--n", type=int, default=80)
a.add_argument("--rate", type=float, default=9)
a.add_argument("--slow-share", type=float, default=0.3)
a.add_argument("--slow-ms", type=int, default=3000)
a.add_argument("--seed", type=int, default=1)
a = a.parse_args()

rnd = random.Random(a.seed)
slow = [rnd.random() < a.slow_share for _ in range(a.n)]
results = []  # (slow?, status, instance, seconds)

def send(is_slow):
    url = f"{a.base}/api/whoami" + (f"?delayMs={a.slow_ms}" if is_slow else "")
    t = time.monotonic()
    try:
        with urllib.request.urlopen(url, timeout=60) as r:
            code, who = r.status, json.load(r)["instance"]
    except urllib.error.HTTPError as e:
        code, who = e.code, "-"
    results.append((is_slow, code, who, time.monotonic() - t))

start, threads = time.monotonic(), []
for i, s in enumerate(slow):
    time.sleep(max(0, start + i / a.rate - time.monotonic()))
    threads.append(threading.Thread(target=send, args=(s,)))
    threads[-1].start()
for t in threads:
    t.join()

print("status:", dict(collections.Counter(r[1] for r in results)))
for who in sorted({r[2] for r in results}):
    mine = [r for r in results if r[2] == who]
    print(f"  {who}: {len(mine)} requests, {sum(r[0] for r in mine)} slow")
for name, kind in (("fast", False), ("slow", True)):
    ts = sorted(r[3] * 1000 for r in results if r[0] == kind and r[1] == 200)
    if ts:
        print(f"{name}: median {statistics.median(ts):.0f} ms, p95 {ts[int(0.95 * (len(ts) - 1))]:.0f} ms, max {ts[-1]:.0f} ms")
