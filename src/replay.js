const gate = new WebAssembly.Instance(
  new WebAssembly.Module(
    Uint8Array.from(
      atob(
        typeof binary === "string"
          ? binary
          : require("fs").readFileSync(__dirname + "/../gate.wasm", "base64"),
      ),
      (x) => x.charCodeAt(0),
    ),
  ),
).exports;
const fields = "receive_ms,type,first,last,event_ms",
  kinds = ["update", "snapshot", "decision", "clock"];
const outcomes = [
  "Clock",
  "Advanced",
  "Old ID",
  "Gap",
  "Snapshot",
  "Stale snapshot",
  "Allowed",
  "Blocked",
  "Unverified",
];
const states = ["Cold", "Ready", "Silent", "Gap"];
function parse(text) {
  const [header, ...lines] = text.trim().split(/\r?\n/);
  if (header !== fields || !lines.length || lines.length > 100000)
    throw Error("Check CSV header and row count in Field guide.");
  let prev = 0;
  return lines.map((line, i) => {
    const [t, type, a, b, e, ...extra] = line.split(","),
      k = kinds.indexOf(type);
    if (
      extra.length ||
      k < 0 ||
      [t, a, b, e].some((v) => !/^\d+$/.test(v) || !Number.isSafeInteger(+v)) ||
      +t < prev ||
      +t > 8640000000000000 ||
      +a > +b ||
      (k === 1 && +a !== +b) ||
      (k > 1 && +b !== 0)
    )
      throw Error("Invalid range, type or time on line " + (i + 2));
    prev = +t;
    return [+t, k, +a, +b, +e];
  });
}
function analyze(data, budget, end) {
  gate.init(budget);
  const incidents = [],
    points = [],
    events = [];
  let open = null,
    previous = null,
    gaps = 0,
    blocked = 0,
    decisions = 0,
    updates = 0;
  function close(t, reason) {
    if (open) {
      open.end = t;
      open.reason = reason;
      open = null;
    }
  }
  function start(t, type, info) {
    close(t, "Superseded by gap");
    open = { start: t, end, type, info, reason: "Open at boundary" };
    incidents.push(open);
  }
  function expire(t) {
    const deadline = gate.freshness() + budget;
    if (gate.status() === 1 && t > deadline)
      start(deadline, "Silence", "Last fresh ID " + gate.watermark());
  }
  for (const [t, k, a, b] of data) {
    expire(t);
    const high = gate.watermark(),
      result = gate.ingest(t, k, a, b);
    if (k === 0) {
      updates++;
      if (previous !== null) points.push([t, t - previous]);
      previous = t;
    }
    if (result === 3) {
      gaps++;
      start(t, "ID gap", "Missing " + (high + 1) + " – " + (a - 1));
    }
    if (result === 1 || result === 4)
      close(t, result === 4 ? "Snapshot applied" : "Fresh update");
    if (k === 2) {
      decisions++;
      if (result === 7) blocked++;
    }
    events.push([t, k, a, b, result, gate.status()]);
  }
  expire(end);
  gate.ingest(end, 3, 0, 0);
  const sorted = points.map((p) => p[1]).sort((a, b) => a - b);
  return {
    budget,
    end,
    updates,
    events,
    points,
    incidents,
    gaps,
    blocked,
    decisions,
    status: states[gate.status()],
    p99: sorted[Math.ceil(sorted.length * 0.99) - 1] ?? "—",
    max: sorted.at(-1) ?? "—",
    duration: incidents.reduce((n, i) => n + i.end - i.start, 0),
  };
}

if (typeof module !== "undefined") module.exports = { parse, analyze };
