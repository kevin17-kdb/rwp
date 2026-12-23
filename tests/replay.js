const assert = require("node:assert/strict");
const { parse, analyze } = require("../src/replay");
const read = (f) => parse(require("fs").readFileSync(f, "utf8"));
const run = (a, b = 120) => analyze(a, b, a.at(-1)[0]);
const trace = read("BTCUSDT.csv");
const r = run(trace);
assert.deepEqual(
  [r.updates, r.duration, r.gaps, r.p99, r.max, r.incidents.length],
  [600, 407, 0, 144, 338, 10],
);
assert.equal(run(trace, 500).duration, 0);
assert.equal(run(trace.filter((_, i) => i < 300 || i >= 303)).status, "Gap");
const test = run(read("tests/incident.csv"));
assert.deepEqual(
  [test.status, test.decisions, test.blocked, test.duration, test.gaps],
  ["Ready", 4, 2, 60, 1],
);
assert.equal(
  run([
    [0, 0, 1, 2],
    [120, 2, 0, 0],
  ]).blocked,
  0,
);
assert.equal(
  run([
    [0, 0, 1, 2],
    [121, 0, 1, 2],
    [135, 3, 0, 0],
  ]).duration,
  15,
);
const header = "receive_ms,type,first,last,event_ms\n";
for (const bad of [
  "1,update,3,2,0",
  "1,unknown,2,3,0",
  "1,update,1,9007199254740992,0",
  "2,update,2,3,1\n1,clock,0,0,0",
  "0,decision,2,3,1",
]) {
  assert.throws(() => parse(header + bad));
}
console.log("WASM replay tests passed");
