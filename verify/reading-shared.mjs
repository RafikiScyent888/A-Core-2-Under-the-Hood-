/* =====================================================================
   EASIER READING IS ONE SETTING FOR THE WHOLE PROGRAM

   Every Cyber Warrior site lives at one web address, so they share the
   browser's storage, and the program's Easier reading is one setting
   there: "cwp-easier-reading", "1" on and "0" off. Switched on anywhere,
   it is on here; switched off anywhere, it is off here. This site had a
   key of its own (c2vm.reading), so a choice made here never reached the
   other sites and theirs never reached this one (moved 22 December 2026,
   the owner: "Do the small fixes").

   Five cases, each in a fresh browser, the storage set before the page
   opens, then the page read as a student meets it:
     1. nothing saved anywhere: off, and nothing is saved until chosen;
     2. switched on on another site: on;
     3. switched off on another site while this site's old key says on:
        off, because the shared setting is the newer choice;
     4. only this site's old key, on: on, and carried over to the shared
        setting so the other sites have it too;
     5. only this site's old key, off: off, and nothing carried over.
   Pressing the switch in Settings is held by verify/page.mjs (PERSIST: it
   saves "1" under the shared setting and stays on after a reload).

   usage: node verify/reading-shared.mjs              the check
          node verify/reading-shared.mjs --calibrate  each plant must fail
   ===================================================================== */
let chromium;
try { ({ chromium } = await import("playwright")); }
catch (e) { ({ chromium } = await import("/opt/node22/lib/node_modules/playwright/index.mjs")); }
import { createServer } from "http";
import { readFileSync, existsSync } from "fs";
import { extname, join, dirname, resolve } from "path";
import { fileURLToPath } from "url";
import { spawnSync } from "child_process";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SHARED = "cwp-easier-reading", OLD = "c2vm.reading", OLD_ON = "dyslexia", OLD_OFF = "default";
const PAGE = "index.html";
/* Whether the page is in its easier reading mode, read off the page itself. */
const IS_ON = () => document.documentElement.getAttribute("data-reading") === "dyslexia";
const PLANTS = {
  oldonly: [["index.html", 'document.documentElement.setAttribute("data-reading", cwpR === "1" ? "dyslexia" : "default");', 'document.documentElement.setAttribute("data-reading", localStorage.getItem("c2vm.reading") === "dyslexia" ? "dyslexia" : "default");']],
  nocarry: [["index.html", '{ cwpR = "1"; localStorage.setItem("cwp-easier-reading", "1"); }', '{ cwpR = "1"; }']],
  oldwins: [["index.html", 'if (cwpR === null && localStorage.getItem("c2vm.reading")', 'if (localStorage.getItem("c2vm.reading")']]
};
const PLANT = (process.argv.find((a) => a.startsWith("--plant=")) || "").slice(8);

if (process.argv.includes("--calibrate")) {
  let caught = 0;
  for (const name of Object.keys(PLANTS)) {
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), "--plant=" + name], { encoding: "utf8", timeout: 600000 });
    const last = (r.stdout || "").trim().split("\n").pop();
    if (r.status === 1) { caught++; console.log(`  ${name}: caught (${last})`); }
    else console.log(`  ${name}: MISSED (exit ${r.status}: ${last})`);
  }
  const n = Object.keys(PLANTS).length;
  console.log(caught === n ? `calibration: ${caught} of ${n} planted faults caught` : `calibration FAILED: ${caught} of ${n}`);
  process.exit(caught === n ? 0 : 1);
}
if (PLANT && !PLANTS[PLANT]) { console.log("no plant called " + PLANT); process.exit(2); }

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2" };
const srv = createServer((req, res) => {
  const u = decodeURIComponent(req.url.split("?")[0]);
  const rel = u === "/" ? "index.html" : u.slice(1), p = join(ROOT, rel);
  if (!existsSync(p) || !p.startsWith(ROOT)) { res.writeHead(404); res.end("no"); return; }
  let body = readFileSync(p);
  for (const [file, from, to] of PLANT ? PLANTS[PLANT] : []) {
    if (file !== rel) continue;
    const t = body.toString();
    if (t.split(from).length !== 2) { console.log("PLANT DID NOT APPLY: " + PLANT + " (its anchor isn't in " + rel + " exactly once)"); process.exit(3); }
    body = Buffer.from(t.replace(from, to));
  }
  res.writeHead(200, { "content-type": TYPES[extname(p)] || "application/octet-stream" });
  res.end(body);
});
await new Promise((r) => srv.listen(0, r));
const base = "http://127.0.0.1:" + srv.address().port + "/";
const br = await chromium.launch({ executablePath: process.env.CHROME || "/opt/pw-browsers/chromium",
  args: ["--headless=new", "--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });

const bad = [];
let checks = 0;
const check = (ok, what) => { checks++; if (!ok) bad.push(what); console.log((ok ? "  ok   " : "  FAIL ") + what); };
async function open(stored) {
  const ctx = await br.newContext({ viewport: { width: 1280, height: 900 } });
  const pg = await ctx.newPage();
  pg.setDefaultTimeout(20000);
  await pg.goto(base + "__blank__");
  await pg.evaluate((s) => { localStorage.clear(); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, stored);
  await pg.goto(base + PAGE, { waitUntil: "load" });
  await pg.waitForTimeout(400);
  return { ctx, pg };
}
const CASES = [
  ["nothing saved anywhere", {}, false, null],
  ["switched on on another site", { [SHARED]: "1" }, true, "1"],
  ["switched off on another site, the old key here on", { [SHARED]: "0", [OLD]: OLD_ON }, false, "0"],
  ["only this site's old key, on", { [OLD]: OLD_ON }, true, "1"],
  ["only this site's old key, off", { [OLD]: OLD_OFF }, false, null]
];
for (const [name, stored, want, keep] of CASES) {
  const { ctx, pg } = await open(stored);
  try {
    const on = await pg.evaluate(IS_ON);
    const shared = await pg.evaluate((k) => localStorage.getItem(k), SHARED);
    check(on === want, `${name}: easier reading is ${on ? "on" : "off"} (wanted ${want ? "on" : "off"})`);
    check(shared === keep, `${name}: the shared setting reads ${JSON.stringify(shared)} (wanted ${JSON.stringify(keep)})`);
  } catch (e) { check(false, `${name}: could not read the page (${String(e.message).split("\n")[0]})`); }
  await ctx.close();
}

await br.close(); srv.close();
console.log((PLANT ? "[plant " + PLANT + "] " : "") + checks + " checks; " + bad.length + " failed");
process.exit(bad.length ? 1 : 0);
