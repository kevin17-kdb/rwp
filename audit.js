// Offline CI entry point. Exit 2 means policy violation, 1 means input error.
const { parse, analyze } = require("./src/replay");
try {
  const [file, limit = "120", tolerance = "0"] = process.argv.slice(2);
  if (
    !file ||
    ![limit, tolerance].every(
      (s) => /^\d+$/.test(s) && Number.isSafeInteger(+s),
    ) ||
    +limit < 1
  )
    throw Error(
      "Usage: node audit.js file.csv [limit_ms] [allowed_flagged_ms]",
    );
  const fs = require("fs");
  if (fs.statSync(file).size > 10485760) throw Error("CSV exceeds 10 MiB");
  const data = parse(fs.readFileSync(file, "utf8"));
  const { events, points, ...r } = analyze(data, +limit, data.at(-1)[0]);
  console.log(JSON.stringify(r, null, 2));
  if (r.gaps || r.blocked || r.duration > +tolerance || r.status !== "Ready")
    process.exitCode = 2;
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
