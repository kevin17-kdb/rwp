let experiment;
function drawFrame() {
  const slider = el("scrub"),
    index = +slider.value,
    r = experiment.rows[index];
  el("backFrame").disabled = !index;
  el("forwardFrame").disabled = index === experiment.rows.length - 1;
  el("position").textContent =
    "Frame " + r.i + " / " + (frames.length - 1) + " · " + r.state;
  el("sequence").textContent = time(r.time) + " UTC · ID " + r.id;
  el("books").innerHTML = [
    ["Exchange", r.reference],
    ["Depth checks only", r.unprotected],
    ["Sequence + depth", r.published],
  ]
    .map(([title, book]) => {
      let html = "<article><h2>" + title + "</h2>";
      if (!book)
        return (
          html +
          '<div class="pause">' +
          (r.state === "Undelivered"
            ? "No message received"
            : "Publication paused<br>Waiting for a usable snapshot") +
          "</div></article>"
        );
      return (
        html +
        table(
          ["Side", "USDT", "BTC"],
          [1, 0].flatMap((s) =>
            [0, 1, 2, 3, 4].map((n) => {
              const j = s ? 4 - n : n,
                [p, q] = book[s][j],
                ref = r.reference[s][j];
              return (
                '<tr><td class="' +
                (s ? "amberText" : "green") +
                '">' +
                (s ? "Ask" : "Bid") +
                " " +
                (j + 1) +
                "</td>" +
                [p, q]
                  .map(
                    (v, k) =>
                      '<td class="' +
                      (v === ref[k] ? "" : "amber") +
                      '">' +
                      (v / (k ? 1e8 : 100)).toFixed(k ? 8 : 2) +
                      "</td>",
                  )
                  .join("") +
                "</tr>"
              );
            }),
          ),
        ) +
        "</article>"
      );
    })
    .join("");
}
function jumpFrame(n) {
  el("scrub").value = n;
  drawFrame();
}
function runLab() {
  const offset = Math.min(
    180,
    Math.max(1, Math.round(+el("offset").value || 1)),
  );
  el("offset").value = offset;
  const r = (experiment = recovery(
    frames,
    offset,
    +el("length").value,
    +el("delay").value,
  ));
  el("compare").innerHTML = table(
    [
      "Consumer",
      "Delivered",
      "Published",
      "Paused",
      "Wrong top 5",
      "Wrong best price",
    ],
    [
      row([
        "Depth checks only",
        r.delivered,
        r.delivered - r.rawPaused,
        r.rawPaused,
        r.wrong,
        r.wrongBest,
      ]),
      row([
        "Sequence + depth",
        r.delivered,
        r.delivered - r.paused,
        r.paused,
        r.errors,
        r.rows.filter((x) =>
          x.published?.some((s, i) => s[0][0] !== x.reference[i][0][0]),
        ).length,
      ]),
    ],
  );
  const err = r.rows.findIndex((x) => x.mismatch),
    fix = r.rows.findIndex((x) => x.state === "Rebuilt");
  el("firstError").disabled = err < 0;
  el("firstFix").disabled = fix < 0;
  el("firstError").onclick = () => jumpFrame(err);
  el("firstFix").onclick = () => jumpFrame(fix);
  el("scrub").max = r.rows.length - 1;
  jumpFrame(err < 0 ? 1 : err);
}
for (const key of ["offset", "length", "delay"]) el(key).onchange = runLab;
el("scrub").oninput = drawFrame;
el("backFrame").onclick = () => jumpFrame(+el("scrub").value - 1);
el("forwardFrame").onclick = () => jumpFrame(+el("scrub").value + 1);
el("example").onclick = () => {
  el("offset").value = 117;
  el("length").value = 3;
  el("delay").value = 4;
  runLab();
};
el("saveLab").onclick = () =>
  download(
    "rift-book.json",
    JSON.stringify({
      symbol: "BTCUSDT",
      priceScale: 100,
      sizeScale: 1e8,
      offset: +el("offset").value,
      removed: +el("length").value,
      delay: +el("delay").value,
      ...experiment,
    }),
    "application/json",
  );
runLab();
if (location.hash === "#lab") tab(3);
