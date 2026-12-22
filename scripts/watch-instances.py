#!/usr/bin/env python3
"""Send steady traffic and print, second by second, which instance answered.

Usage: scripts/watch-instances.py BASE_URL [--seconds 20] [--rate 8] [--delay-ms 300]
Stop or start a backend in another terminal while it runs.
"""
import argparse, collections, json, threading, time, urllib.error, urllib.request

a = argparse.ArgumentParser()
a.add_argument("base")
a.add_argument("--seconds", type=int, default=20)
a.add_argument("--rate", type=int, default=8)  # under the 10 r/s limit
a.add_argument("--delay-ms", type=int, default=300)
a = a.parse_args()

seen = collections.defaultdict(collections.Counter)  # second -> instance or error
worst = collections.defaultdict(float)               # second -> slowest answer
codes = collections.Counter()

def send(second):
    t = time.monotonic()
    try:
        with urllib.request.urlopen(f"{a.base}/api/whoami?delayMs={a.delay_ms}", timeout=30) as r:
            code, who = r.status, json.load(r)["instance"]
    except urllib.error.HTTPError as e:
        code, who = e.code, f"HTTP {e.code}"
    except OSError as e:
        code, who = "error", type(e).__name__
    codes[code] += 1
    seen[second][who] += 1
    worst[second] = max(worst[second], time.monotonic() - t)

start, threads = time.monotonic(), []
for i in range(a.seconds * a.rate):
    time.sleep(max(0, start + i / a.rate - time.monotonic()))
    threads.append(threading.Thread(target=send, args=(i // a.rate,)))
    threads[-1].start()
for t in threads:
    t.join()

for s in sorted(seen):
    print(f"{s:3d}s  slowest {worst[s]:5.2f} s  " + "  ".join(f"{w}={n}" for w, n in sorted(seen[s].items())))
print("status:", dict(codes))
