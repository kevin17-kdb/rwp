"use strict";
const $ = (s) => document.querySelector(s),
  el = (id) => $("#" + id);
const time = (t) => new Date(t).toISOString().slice(11, 23);
const fmt = (n) => n.toLocaleString("en-US");
let original = parse(trace),
  label = "BTCUSDT · Binance Spot",
  data,
  report,
  selected = 0,
  page = 0,
  socket = null,
  timer,
  simulation = false,
  ending,
  source = "Recording",
  message = "";
function table(head, body) {
  return (
    '<div class="scroll"><table><thead><tr>' +
    head.map((h) => "<th>" + h + "</th>").join("") +
    "</tr></thead><tbody>" +
    body.join("") +
    "</tbody></table></div>"
  );
}
const row = (cells, attr = "") =>
  "<tr " +
  attr +
  ">" +
  cells.map((c) => "<td>" + c + "</td>").join("") +
  "</tr>";
function render() {
  el("mode").textContent = simulation ? "Fault replay" : source;
  el("name").textContent = label;
  el("notice").textContent = message;
  data = original;
  if (simulation) {
    const updates = original.filter((r) => r[1] === 0);
    const cut = new Set(
      updates.slice(
        Math.floor(updates.length / 2),
        Math.floor(updates.length / 2) + 3,
      ),
    );
    data = original.filter((r) => !cut.has(r));
    el("notice").textContent =
      "Fault replay · Three depth updates removed from a copy. Exported reports reflect this scenario.";
  }
  el("inject").textContent = simulation
    ? "Restore original"
    : "Simulate feed loss";
  el("inject").disabled =
    !!socket || original.filter((r) => r[1] === 0).length < 8;
  const begin = data[0][0],
    end = Math.max(ending || 0, data.at(-1)[0]);
  report = analyze(data, +el("limit").value, end);
  const r = report;
  el("dates").textContent =
    new Date(begin).toISOString().slice(0, 10) + " · " + time(begin) + " UTC";
  el("stats").innerHTML = [
    [
      "Depth updates",
      fmt(r.updates),
      ((end - begin) / 1000).toFixed(2) + " s observed",
      "",
    ],
    ["P99 arrival interval", r.p99 + " ms", "Peak " + r.max + " ms", ""],
    [
      "Sequence gaps",
      r.gaps,
      "End state · " + r.status,
      r.status === "Ready" ? "green" : "amber",
    ],
    [
      "Flagged time",
      fmt(r.duration) + " ms",
      r.decisions
        ? r.blocked + " / " + r.decisions + " decisions blocked"
        : r.incidents.length + " intervals · No decision log",
      r.duration ? "amber" : "",
    ],
  ]
    .map(
      ([a, b, c, d]) =>
        "<article><p>" +
        a +
        '</p><strong class="' +
        d +
        '">' +
        b +
        "</strong><p>" +
        c +
        "</p></article>",
    )
    .join("");
  el("range").textContent = time(begin) + " → " + time(end) + " UTC";
  el("count").textContent = r.incidents.length + " intervals";
  selected = Math.min(selected, Math.max(0, r.incidents.length - 1));
  const list = r.incidents.slice(0, 500);
  el("incidents").innerHTML = list.length
    ? table(
        ["Start · UTC", "Signal", "Duration", "Resolution"],
        list.map((i, n) =>
          row(
            [
              time(i.start),
              '<button class="amber">' + i.type + "</button>",
              i.end - i.start + " ms",
              i.reason,
            ],
            'data-index="' + n + '"',
          ),
        ),
      ) + (r.incidents.length > 500 ? "First 500 shown. Export for all." : "")
    : "<p>No gaps or silence detected.</p>";
  el("incidents")
    .querySelectorAll("[data-index]")
    .forEach(
      (tr) =>
        (tr.onclick = () => {
          selected = +tr.dataset.index;
          detail();
        }),
    );
  detail();
  log();
  if (!socket) {
    el("policies").innerHTML = table(
      ["Limit", "Intervals", "Flagged time", "Blocked decisions"],
      [...el("limit").options].map((o) => {
        const p = +o.value === r.budget ? r : analyze(data, +o.value, end);
        return row(
          [
            '<button data-ms="' + p.budget + '">' + p.budget + " ms</button>",
            p.incidents.length,
            fmt(p.duration) + " ms",
            p.decisions ? p.blocked : "—",
          ],
          p === r ? 'class="selected"' : "",
        );
      }),
    );
    el("policies")
      .querySelectorAll("button")
      .forEach(
        (b) =>
          (b.onclick = () => {
            el("limit").value = b.dataset.ms;
            render();
          }),
      );
  } else el("policies").textContent = "Stop capture to compare limits.";
}
function detail() {
  const i = report.incidents[selected];
  el("incidents")
    .querySelectorAll("tr[data-index]")
    .forEach((tr) =>
      tr.classList.toggle("selected", +tr.dataset.index === selected),
    );
  el("detail").innerHTML = i
    ? '<h3 class="amber">' +
      i.type +
      " · " +
      (i.end - i.start) +
      " ms</h3><p>" +
      (i.type === "ID gap"
        ? "Continuity lost. Require a synchronized snapshot before trusting new deltas."
        : "No advancing update arrived within " +
          report.budget +
          " ms. Check consumer stalls and network timing.") +
      "</p><div>" +
      i.info +
      "</div><div>" +
      time(i.start) +
      " → " +
      time(i.end) +
      "</div><div>" +
      i.reason +
      "</div>"
    : "<p>Choose a stricter limit or simulate feed loss to investigate an interval.</p>";
  chart();
}
function chart() {
  const svg = el("chart"),
    w = svg.clientWidth,
    h = svg.clientHeight;
  if (!w || !report) return;
  const { points, budget, end, max, incidents } = report,
    begin = data[0][0],
    top = Math.ceil((Math.max(budget, +max || 0) * 1.12) / 4) * 4;
  const x = (t) => 46 + ((w - 60) * (t - begin)) / Math.max(1, end - begin),
    y = (v) => h - 28 - ((h - 42) * v) / top;
  let s =
    '<defs><linearGradient id="fill" x2="0" y2="1"><stop stop-color="#bcf878" stop-opacity=".32"/><stop offset="1" stop-color="#bcf878" stop-opacity="0"/></linearGradient></defs>';
  const line = (x1, y1, x2, y2, c, d = "") =>
    '<line x1="' +
    x1 +
    '" y1="' +
    y1 +
    '" x2="' +
    x2 +
    '" y2="' +
    y2 +
    '" stroke="' +
    c +
    '" ' +
    d +
    "/>";
  const text = (a, b, v) =>
    '<text x="' +
    a +
    '" y="' +
    b +
    '" fill="#94a1b2" font-size="11" font-family="monospace">' +
    v +
    "</text>";
  for (let j = 0; j <= 4; j++) {
    let v = (j * top) / 4;
    s += line(46, y(v), w - 14, y(v), "#28303a") + text(1, y(v) + 4, v);
  }
  const ticks = w < 550 ? 3 : 7;
  for (let j = 0; j < ticks; j++) {
    let t = Math.round(begin + ((end - begin) * j) / (ticks - 1));
    s += text(x(t) - (j === ticks - 1 ? 45 : 18), h - 5, time(t).slice(0, 8));
  }
  const chosen = incidents[selected];
  if (chosen)
    s +=
      '<rect x="' +
      x(chosen.start) +
      '" y="10" height="' +
      (h - 38) +
      '" width="' +
      Math.max(3, x(chosen.end) - x(chosen.start)) +
      '" fill="#ffbc71" opacity=".2"/>';
  // Preserve the peak interval per horizontal pixel.
  const buckets = new Map();
  for (const p of points) {
    let col = Math.floor(x(p[0]));
    if (!buckets.has(col) || buckets.get(col)[1] < p[1]) buckets.set(col, p);
  }
  const path = [...buckets.values()]
    .map((p) => x(p[0]) + "," + y(p[1]))
    .join(" ");
  if (path)
    s +=
      '<polygon points="46,' +
      y(0) +
      " " +
      path +
      " " +
      x(points.at(-1)[0]) +
      "," +
      y(0) +
      '" fill="url(#fill)"/><polyline points="' +
      path +
      '" fill="none" stroke="#bcf878" stroke-width="1.6"/>';
  s += line(
    46,
    y(budget),
    w - 14,
    y(budget),
    "#ffba74",
    'stroke-dasharray="5 5"',
  );
  for (const [t, v] of buckets.values())
    if (v > budget)
      s +=
        '<circle cx="' + x(t) + '" cy="' + y(v) + '" r="3.3" fill="#ffba74"/>';
  svg.innerHTML = s;
  const out = $("output");
  svg.onpointermove = (e) => {
    if (!points.length) return;
    let pos = e.clientX - svg.getBoundingClientRect().left;
    const p = [...buckets.values()].reduce((a, b) =>
      Math.abs(x(a[0]) - pos) < Math.abs(x(b[0]) - pos) ? a : b,
    );
    out.hidden = false;
    out.style.left = Math.max(0, Math.min(w - 190, pos)) + "px";
    out.textContent = time(p[0]) + " · " + p[1] + " ms";
  };
  svg.onpointerleave = () => (out.hidden = true);
}
function log() {
  const f = el("filter").selectedIndex;
  const items = report.events.filter(
    (e) => !f || (f === 1 ? [2, 3, 5, 7, 8].includes(e[4]) : e[1] === 2),
  );
  const pages = Math.max(1, Math.ceil(items.length / 50));
  page = Math.min(page, pages - 1);
  el("rows").innerHTML = table(
    ["Receive UTC", "Type", "First", "Last", "Result", "Gate"],
    items
      .slice(page * 50, page * 50 + 50)
      .map(([t, k, a, b, r, s]) =>
        row([time(t), kinds[k], a, b, outcomes[r], states[s]]),
      ),
  );
  el("page").textContent =
    page + 1 + " / " + pages + " · " + items.length + " events";
  el("prev").disabled = !page;
  el("next").disabled = page + 1 === pages;
}
el("prev").onclick = () => {
  page--;
  log();
};
el("next").onclick = () => {
  page++;
  log();
};
el("filter").onchange = () => {
  page = 0;
  log();
};
function tab(n) {
  document.body.classList.toggle("labMode",n===3);
  $("h1").textContent=n===3?"Order book recovery":"Feed integrity";
  document.querySelectorAll("section").forEach((s, i) => (s.hidden = i !== n));
  document
    .querySelectorAll("nav button")
    .forEach((b, i) => b.classList.toggle("on", i === n));
  chart();
}
document
  .querySelectorAll("nav button")
  .forEach((b, i) => (b.onclick = () => tab(i)));
function load(rows, title, mode) {
  original = rows;
  label = title;
  source = mode;
  ending = 0;
  simulation = false;
  message = "";
  page = selected = 0;
  el("filter").selectedIndex = 0;
  tab(0);
  render();
}
el("limit").onchange = () => {
  selected = 0;
  render();
};
el("inject").onclick = () => {
  simulation = !simulation;
  selected = 0;
  render();
  if (simulation) {
    const gap = report.incidents.findIndex((i) => i.type === "ID gap");
    if (gap >= 0) {
      selected = gap;
      detail();
      el("incidents")
        .querySelector(".selected")
        ?.scrollIntoView({ block: "nearest" });
    }
  }
};
el("sample").onclick = () =>
  load(parse(trace), "BTCUSDT · Binance Spot", "Recording");
el("import").onclick = () => el("file").click();
el("file").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    if (file.size > 10485760) throw Error("CSV exceeds 10 MiB.");
    const rows = parse(await file.text());
    if (!socket) load(rows, file.name, "Imported");
  } catch (err) {
    message = err.message;
    el("notice").textContent = message;
  }
  e.target.value = "";
};
function download(name, content, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function exportRows() {
  const rows = data.slice();
  if (report.end > rows.at(-1)[0]) rows.push([report.end, 3, 0, 0, 0]);
  return rows;
}
el("csv").onclick = () =>
  download(
    "rift.csv",
    fields +
      "\n" +
      exportRows()
        .map(([t, k, a, b, e]) => [t, kinds[k], a, b, e].join(","))
        .join("\n"),
    "text/csv",
  );
el("export").onclick = () => {
  const { events, points, ...summary } = report;
  download(
    "rift-report.json",
    JSON.stringify(
      {
        label,
        source,
        simulation,
        begin: data[0][0],
        ...summary,
        decisionLog: events
          .filter((e) => e[1] === 2)
          .map((e) => ({
            time: e[0],
            result: outcomes[e[4]],
            state: states[e[5]],
          })),
      },
      null,
      2,
    ),
    "application/json",
  );
};
function controls(active) {
  ["pair", "import", "sample", "inject"].forEach(
    (id) => (el(id).disabled = active),
  );
  el("live").textContent = active ? "■  Stop capture" : "◉  Start capture";
}
function stop(msg) {
  if (!socket) return;
  const ws = socket;
  socket = null;
  ws.close();
  clearInterval(timer);
  if (source === "Capturing") {
    source = "Captured";
    ending = Math.max(Date.now(), original.at(-1)[0]);
  }
  message = msg;
  controls(false);
  render();
}
el("live").onclick = () => {
  if (socket) return stop("");
  const pair = el("pair").value;
  let ws;
  try {
    ws =
      location.origin === "http://127.0.0.1:8765"
        ? new EventSource("/feed/" + pair)
        : new WebSocket(
            "wss://data-stream.binance.vision/ws/" +
              pair.toLowerCase() +
              "@depth@100ms",
          );
  } catch {
    el("notice").textContent = "Connection unavailable. Import a CSV instead.";
    return;
  }
  socket = ws;
  controls(true);
  message = "Connecting to Binance Spot…";
  el("notice").textContent = message;
  const start = Date.now();
  timer = setInterval(() => {
    if (source === "Capturing") {
      ending = Math.max(Date.now(), original.at(-1)[0]);
      render();
    } else if (Date.now() - start > 12000)
      stop("No updates received. Check network or import a CSV.");
  }, 500);
  ws.onmessage = (e) => {
    if (socket !== ws) return;
    const now = Date.now();
    try {
      const { U, u, E, s, e: kind } = JSON.parse(e.data);
      if (
        kind !== "depthUpdate" ||
        s !== pair ||
        ![U, u, E].every((n) => Number.isSafeInteger(n) && n >= 0) ||
        U > u
      )
        throw Error();
      const r = [now, 0, U, u, E];
      if (source !== "Capturing")
        load([r], pair + " · Binance Spot", "Capturing");
      else if (now < original.at(-1)[0])
        stop("Receive clock moved backwards. Capture stopped.");
      else original.push(r);
      if (original.length >= 10000)
        stop("10,000 update limit reached. Export this session.");
    } catch {
      stop("Unexpected stream data. Capture stopped.");
    }
  };
  ws.onclose = ws.onerror = () => {
    if (socket === ws)
      stop("Stream disconnected. Check regional availability or import a CSV.");
  };
};
window.addEventListener("resize", chart);
render();
