# Can a valid-looking order book be wrong?

A student can test this using public feeds without paying for historical tick data, placing an order or connecting to a broker. A price ladder can look plausible after missing a message that removed a price level. Check that claim with a controlled fault and a reference at the same update ID.

## Three-minute demo

1. Open index.html and select **Recovery lab**. This tab has its own 200-frame recording, separate from the timing dashboard.
2. Select **Best price example**. The baseline is frame 116. Frames 117–119 are deliberately dropped. At frame 120 the depth-only consumer still shows an uncrossed bid/ask of 46,583.30 / 46,583.31 USDT. The exchange snapshot at ID 105928551660 shows 46,580.00 / 46,580.01. Even the spread looks right. Both prices are 3.30 USDT too high.
3. The guarded consumer sees the discontinuity and pauses. Click **First rebuild**. At frame 128 it can publish again. The first recovery attempt was insufficient because the top five had moved outside the guaranteed snapshot depth. Inspect the rows via **Evidence**.
4. Set updates removed to zero. Both consumers agree wherever they publish. There may still be pauses because only 20 levels per side were captured.
5. Set the first skipped index to 50, remove three messages and keep a four-frame delay. Observe that top-five quantities or deeper prices can be wrong even when the best prices agree.
6. Predict what happens with zero snapshot delay. Test it. Then rerun the sweep with node tests/book.js.

## Protocol and implementation

The dataset contains 200 consecutive BTCUSDT diff depth updates paired with public partial depth snapshots at equal final IDs on 23 December 2026. See the [exchange stream specification](https://github.com/binance/binance-spot-api-docs/blob/master/web-socket-streams.md). No original packet loss is claimed. The two channels share a venue and connection. The snapshot is an external reference for the reconstruction, not an independent venue or clock.

Each book.json row holds [first ID, last ID, event ms, bid edits, ask edits, bid snapshot, ask snapshot]. Prices use integer cents and quantities use 10^-8 BTC. For a fresh capture run record_book.py in a separate directory. Keep the original fixture for regression tests. A fresh capture can have different length and outcomes.

The C++ core in src/book.cpp maintains two sorted arrays with 512 slots per side per consumer. The JS driver in src/book.js handles sequencing and simulated snapshot delivery. Positive quantities overwrite the price level, zero deletes it. Lookup and shifting are O(levels) per edit. Top-five reads have constant cost. Fixed storage avoids allocator traffic within the C++ update loop. JavaScript and the host boundary still have overhead.

Both consumers withhold publication on crossed books, capacity overflow, fewer than five levels or insufficient known depth. The additional guard triggers if first ID exceeds previous high ID plus one. The consumer requests the reference snapshot as of the trigger, waits D frames, installs it and replays subsequent buffered edits. If depth is still insufficient, it retries. It never uses future snapshots to choose whether to publish. With D=0 a rebuild directly uses the current reference, so this case is an optimistic bound.

## Reproduce the experiment

Run **node tests/book.js** using Node 20+. For each delay D, start at every index i from 1 through 196-D. Initialize from frame i-1, remove three consecutive messages and replay the remaining suffix. Frame indices are zero-based. The experiment counts only delivered frames after baseline. A mismatch is any difference in any of the first five price and size pairs on either side. Pauses are excluded from both correct and incorrect publication counts.

| Delay in frames | Scenarios | Depth-only publications | Depth-only mismatches | Guarded publications | Guarded mismatches |
|---:|---:|---:|---:|---:|---:|
| 0 | 196 | 19,306 | 131 | 19,306 | 0 |
| 1 | 195 | 16,442 | 130 | 16,394 | 0 |
| 4 | 192 | 9,292 | 130 | 9,156 | 0 |
| 8 | 188 | 4,238 | 130 | 4,038 | 0 |

The four-frame test had 46 scenarios with a mismatch and one scenario with incorrect best prices. Fewer publications are the cost of pausing. Comparing totals across different delays also changes the number of eligible starts. These are overlapping replays of one short capture. They cannot estimate venue reliability, trading profit, production latency or a universal error rate.

## Interview practice

- **Why use update IDs if a timer exists?** A missing change can go unnoticed when later messages arrive on time. A timer can also fire during a quiet period with no missing IDs.
- **Why check depth coverage?** If the fifth best bid falls below the lowest bid in the starting snapshot, a better unseen level may exist. Checking that five visible rows remain is insufficient.
- **Why can recovery take eight frames with a four-frame delay?** A delayed snapshot may leave too little known depth after catch-up. The consumer waits for a second snapshot.
- **What would you test next?** Record a second session and hold it out while tuning the policy. Compare the fixed arrays with a tick-indexed book under identical edits. Measure update cost separately from replay, parsing and I/O.
- **What did you personally contribute?** Explain the parts you investigated, implemented or verified yourself. A useful first extension is to add a test for dropping a single deletion and show why the resulting stale quote persists.
