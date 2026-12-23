// Each run owns a separate WebAssembly memory instance.
const bookModule = new WebAssembly.Module(
  Uint8Array.from(
    atob(
      typeof bookBinary === "string"
        ? bookBinary
        : require("fs").readFileSync(__dirname + "/../book.wasm", "base64"),
    ),
    (x) => x.charCodeAt(0),
  ),
);
function recovery(frames, loss, length, delay) {
  if (
    ![loss, length, delay].every(Number.isInteger) ||
    loss < 1 ||
    length < 0 ||
    delay < 0 ||
    loss + length + delay >= frames.length
  )
    throw Error("Invalid scenario");
  const engine = () => new WebAssembly.Instance(bookModule).exports;
  const raw = engine(),
    guard = engine();
  function apply(b, f, snapshot = false) {
    if (snapshot) b.clearBook();
    for (let side = 0; side < 2; side++)
      for (const [price, size] of f[(snapshot ? 5 : 3) + side])
        b.level(side, price, size);
    if (snapshot) b.seal();
  }
  function read(b) {
    return [0, 1].map((side) =>
      Array.from({ length: 5 }, (_, i) => [
        b.priceAt(side, i),
        b.sizeAt(side, i),
      ]),
    );
  }
  const equal = (a, b) =>
    a.every((side, s) =>
      side.every(([p, q], i) => p === b[s][i][0] && q === b[s][i][1]),
    );
  // Begin at the last intact snapshot. No lookahead into future book states.
  const base = loss - 1;
  apply(raw, frames[base], true);
  apply(guard, frames[base], true);
  let rawPending = -1;
  let high = frames[base][1],
    pending = -1,
    reloads = 0;
  const rows = [];
  for (let i = base; i < frames.length; i++) {
    const f = frames[i],
      lost = i >= loss && i < loss + length;
    let state = "Ready";
    if (i === base) state = "Baseline";
    else if (lost) state = "Undelivered";
    else {
      if (rawPending < 0) {
        apply(raw, f);
        if (!raw.coverage()) rawPending = i;
      }
      if (rawPending >= 0 && i - rawPending >= delay) {
        apply(raw, frames[rawPending], true);
        for (let j = rawPending + 1; j <= i; j++) apply(raw, frames[j]);
        rawPending = raw.coverage() ? -1 : i;
      }
      if (pending < 0) {
        if (f[0] > high + 1) pending = i;
        else if (f[1] > high) {
          apply(guard, f);
          high = f[1];
          if (!guard.coverage()) pending = i;
        }
      }
      if (pending >= 0) {
        state = "Paused";
        if (i - pending >= delay) {
          // Install a delayed snapshot from the trigger ID and replay queued deltas.
          apply(guard, frames[pending], true);
          high = frames[pending][1];
          reloads++;
          let contiguous = true;
          for (let j = pending + 1; j <= i; j++) {
            if (frames[j][0] > high + 1) {
              contiguous = false;
              break;
            }
            if (frames[j][1] > high) {
              apply(guard, frames[j]);
              high = frames[j][1];
            }
          }
          if (contiguous && guard.coverage()) {
            pending = -1;
            state = "Rebuilt";
          } else pending = i;
        }
      }
    }
    const reference = [f[5].slice(0, 5), f[6].slice(0, 5)],
      unprotected = rawPending >= 0 || lost ? null : read(raw);
    const published = lost || pending >= 0 ? null : read(guard);
    rows.push({
      i,
      id: f[1],
      time: f[2],
      state,
      reference,
      unprotected,
      published,
      mismatch: !!unprotected && !equal(unprotected, reference),
      bad: !!published && !equal(published, reference),
    });
  }
  const delivered = rows.filter(
    (r) => r.state !== "Undelivered" && r.i !== base,
  );
  return {
    rows,
    rawPaused: delivered.filter((r) => !r.unprotected).length,
    reloads,
    delivered: delivered.length,
    wrong: delivered.filter((r) => r.mismatch).length,
    wrongBest: delivered.filter((r) =>
      r.unprotected?.some((s, i) => s[0][0] !== r.reference[i][0][0]),
    ).length,
    errors: delivered.filter((r) => r.bad).length,
    paused: delivered.filter((r) => !r.published).length,
  };
}
if (typeof module !== "undefined") module.exports = { recovery };
