# Rift | Market data incident replay

**Would our consumer have used an incomplete or stale feed when it made a decision?**

Rift audits receive-side depth metadata and application decision timestamps. An execution engineer can attach a JSON incident report to a bug, replay the same trace locally and enforce a time budget in CI. It runs offline with a C++20 state machine compiled to WebAssembly. There are no API keys or trading functions.

## Featured experiment · Order book recovery

Open **index.html → Recovery lab**. Can a one-cent spread hide a wrong price? Replay two C++ books against real Binance snapshots, drop three updates and inspect the first divergence and recovery. The sweep covers 771 overlapping loss scenarios from one recording. [Demo, results, methodology and engineering questions](EXPERIMENT.md).

Run `node tests/book.js` to reproduce the sweep. The recovery lab uses book.json and book.wasm. The timing dashboard below uses a separate recording and gate.wasm.

## Try it in two minutes

1. Open **index.html** in a modern browser. All assets are embedded. The bundled file is a capture of 600 BTCUSDT Binance Spot depth updates at 100 ms cadence, recorded on 23 December 2026 UTC using capture.py. Only IDs and timestamps were retained.
2. At 120 ms, the trace has 407 ms of flagged time over 59.90 seconds, ten silence intervals, and zero sequence gaps. The nearest-rank p99 interval is 144 ms. Select 500 ms in Policy comparison. No intervals remain. Raising the limit also delays detection.
3. Select **Simulate feed loss**. Removing three messages creates a missing range from 105927171666 through 105927171908. The gate stays closed even at 500 ms. Restore the original to discard this experiment.
4. Set 120 ms and import **tests/incident.csv**. This small synthetic test includes four decision markers, a rejected snapshot and a successful recovery. Two decisions would have been blocked. Inspect Event log and download the JSON report.
5. Record a new session with **Start capture**. Direct WebSocket connectivity depends on the browser, network and venue availability. Export the CSV before leaving. Sessions are held in memory.

## Local relay and independent recorder

Use Python 3.10 or newer. In Windows PowerShell use py instead of python where needed.

```sh
python -m pip install -r requirements.txt
python serve.py
```

Open http://127.0.0.1:8765 and select Start capture. This loopback server forwards public metadata via Server-Sent Events. The browser timestamps receipt after the relay. For a capture independent of the browser, run the following in a terminal with UTF-8 redirection.

```sh
python capture.py --symbol ETHUSDT --count 600 > session.csv
```

## Use in a pipeline

Node.js 20+ with no npm packages. Arguments are CSV, maximum silence in ms, and allowed total flagged ms. The latter defaults to zero. Exit 0 means pass, 1 indicates an input error, 2 indicates an ID gap, blocked decision, excess duration or a final state other than Ready.

```sh
node audit.js BTCUSDT.csv 120 450
node audit.js tests/incident.csv 120
```

One sequence domain per UTF-8 file. Use the header below, no quoting, integer values up to Number.MAX_SAFE_INTEGER, and ordered UTC epoch milliseconds. Ties follow file order. Use the same receive clock for decisions and feed updates. Clock rows bound idle tails. The dashboard accepts up to 100,000 rows or 10 MiB and stops live capture at 10,000 updates.

```csv
receive_ms,type,first,last,event_ms
1000,update,10,12,980
1140,decision,0,0,0
1150,update,15,16,1140
1180,snapshot,16,16,0
1200,clock,0,0,0
```

The update columns correspond to U, u and E in the [Binance Spot diff depth protocol](https://github.com/binance/binance-spot-api-docs/blob/master/web-socket-streams.md#diff-depth-stream). A snapshot row represents successful installation by an upstream synchronizer after handling buffered deltas. The browser never invents a snapshot. Other feeds need an adapter with equivalent contiguous inclusive ranges.

## Design and failure modes

- **Capture boundary.** A direct WebSocket, local SSE relay or ordered CSV feeds the same replay path. A disconnect ends the session. No silent splice across reconnects. The original capture remains separate from fault injection.
- **Single writer.** One gate per ordered sequence domain. The state fits in constant space and uses only integer arithmetic, without allocation or locks. Independent domains can run on separate workers. Calls to the shared WebAssembly instance are synchronous. Each replay resets it.
- **Idempotence.** Old IDs cannot refresh freshness. Overlapping ranges can extend the high watermark. A jump closes the gate, including when a message arrives late. A synchronized snapshot at or above the highest observed ID resets it. Late data alone cannot repair continuity.
- **Timing.** Age strictly greater than the budget blocks decisions. Duration starts at the deadline, ends on recovery or the observation boundary and excludes the cold period before the first baseline. Cold decisions are blocked. An arriving gap supersedes silence, so time is never double counted. Interarrival statistics include all update rows, even old IDs. Event timestamps are retained for inspection only.
- **Presentation.** Replay storage is O(n). Sorting intervals costs O(n log n) per policy. The plot retains peak intervals per pixel. The list shows the first 500 incidents and JSON contains all. Live display refreshes every 500 ms, reprocessing the bounded trace. Browser pauses, relay overhead, clock changes and quiet markets can affect measurements.
- **Scope.** Ready indicates relative continuity from the first observed update or installed snapshot. There is no full order book validation, exchange-side outage attribution, automated execution or guaranteed latency. A fresh sequence can carry bad prices. No decision markers means there is no evidence about impact on orders.
- **Scaling beyond the demo.** Partition durable input by venue, session and instrument. Preserve order within partitions. Checkpoint the high ID, freshness, state, policy version and input offset together. Replay from that offset after failure. Deduplicate reports by session, offset and policy. On queue overflow, record an explicit discontinuity and require re-synchronization. These distributed services are future work.

## Build, test and measure

The committed index.html runs directly. Edit src and run python build.py to bundle. After C++ changes use Zig 0.13.0 on PATH, or set ZIG to its executable. The CI workflow rebuilds and checks generated assets.

```sh
WASM_REBUILD=1 python build.py
g++ -std=c++20 -O2 tests/test.cpp -o test && ./test
node tests/replay.js
g++ -std=c++20 -O3 tests/bench.cpp -o bench && ./bench
python -m pip install playwright
python -m playwright install chromium
python tests/browser.py
```

The benchmark replays a seeded mix of advances, decisions, gaps, old IDs and snapshots. It uses two warm-ups and 30 timed batches of one million events. Report median and p95 of **batch averages** with compiler flags and hardware. It excludes parsing, network, WebAssembly, rendering and disk. No individual tail-latency claim follows from these timings.

## Hosting

Serve index.html from a static host such as GitHub Pages. Only the optional loopback relay requires Python. Keep private capture files outside this repository. The bundled CSV is the public-feed example.
