const assert = require("node:assert/strict");
const frames = require("../book.json");
const { recovery } = require("../src/book");
assert.equal(frames.length, 200);
for (let i = 1; i < frames.length; i++)
  assert.equal(frames[i][0], frames[i - 1][1] + 1);
const example = recovery(frames, 117, 3, 4);
assert.equal(example.rows[4].unprotected[0][0][0], 4658330);
assert.equal(example.rows[4].reference[0][0][0], 4658000);
assert.equal(example.rows[4].published, null);
assert.equal(example.rows.find((r) => r.state === "Rebuilt").i, 128);
for (const delay of [0, 1, 4, 8]) {
  const control = recovery(frames, 1, 0, delay);
  assert.equal(control.wrong + control.errors, 0);
  const totals = {
    delay,
    scenarios: 0,
    wrongRuns: 0,
    wrongBestRuns: 0,
    rawPublished: 0,
    guardedPublished: 0,
    rawWrong: 0,
    guardedWrong: 0,
  };
  for (let i = 1; i + 3 + delay < frames.length; i++) {
    const r = recovery(frames, i, 3, delay);
    totals.scenarios++;
    totals.wrongRuns += Number(r.wrong > 0);
    totals.wrongBestRuns += Number(r.wrongBest > 0);
    totals.rawPublished += r.delivered - r.rawPaused;
    totals.guardedPublished += r.delivered - r.paused;
    totals.rawWrong += r.wrong;
    totals.guardedWrong += r.errors;
    assert.equal(r.errors, 0);
    assert.equal(r.rows.filter((x) => x.state === "Undelivered").length, 3);
    if (delay) assert.equal(r.rows[4].published, null);
  }
  console.log(JSON.stringify(totals));
}
