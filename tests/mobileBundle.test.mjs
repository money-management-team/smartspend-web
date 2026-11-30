import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { LAUNCH_WRITES } from "./helpers/launchWrites.mjs";

/*
 * Real production builds, written to temporary folders (never to dist/), with
 * Mobile off and on. A bundler can keep code a flag "removes", so the claims
 * here are checked on the output itself:
 *
 *   off: no Mobile chunk, no Mobile string, no Mobile CSS; the stylesheet is
 *        the Desktop one, rule for rule.
 *   on:  the Mobile code is in its own lazy chunk, not in the entry bundle.
 *
 * Slow (two builds, ~10 s); it needs no network and no backend.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const VITE = path.join(ROOT, "node_modules/vite/bin/vite.js");
const SENTINEL = "SMARTSPEND_MOBILE_S04B4";
const MOBILE_STRINGS = [
  SENTINEL, "sm-root", "data-sm-build", "smartspend:presentation", "Mobile Foundation preview", "virtual:smartspend-mobile", "sm-sheet",
  // S04B1: the screens, the identity guard, the money layer and the entry
  "sm-money", "sm-identity", "sm-boot", "data-sm-identity", "smartspend:storage-probe", "Your session changed", "Balances by currency",
  "Open the Mobile version?", "MobileApp", "MobileEntry", "/m/enter", "--sm-",
  // S04B2: Activity, filters, a transaction's page
  "sm-tx", "sm-day-title", "sm-filter-form", "sm-status", "Reset all filters", "Unknown status", "The movements SmartSpend recorded on each account", "/m/activity",
  // S04B3: Planning, budgets, goals and recurring rules
  "sm-progress", "sm-plan-row", "sm-plan-link", "Mobile shows your plan", "These are rules, not transactions", "/m/planning",
  // S04B4: categories, the first write
  "sm-cat-badge", "sm-cat-form", "We couldn't confirm the result", "Mobile won't send it again by itself", "/m/planning/categories",
];

const cleanEnv = (extra = {}) => {
  const env = { ...process.env };
  for (const key of ["VITE_MOBILE_ENABLED", "SMARTSPEND_MOBILE_RELEASE_APPROVED", "VITE_SMART_SAVINGS_ENABLED", "NODE_OPTIONS"]) delete env[key];
  return { ...env, ...extra };
};

const dirs = [];
function build(name, extra, args = []) {
  const out = mkdtempSync(path.join(tmpdir(), `smartspend-bundle-${name}-`));
  dirs.push(out);
  execFileSync(process.execPath, [VITE, "build", "--outDir", out, "--emptyOutDir", ...args], {
    cwd: ROOT,
    env: cleanEnv(extra),
    stdio: "pipe",
  });
  return out;
}

const files = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => path.join(entry.parentPath, entry.name));
const text = (file) => readFileSync(file, "utf8");
const stylesheets = (dir) => files(dir).filter((file) => /assets[\\/]style-[^\\/]+\.css$/.test(file));
const entryOf = (dir) => files(dir).find((file) => /assets[\\/]index-[^\\/]+\.js$/.test(file));
const assets = (dir) => files(dir).filter((file) => /\.(js|css|html)$/.test(file));

// The rules of a minified stylesheet, split at top-level closing braces.
function topLevelRules(css) {
  const rules = [];
  let depth = 0;
  let start = 0;

  for (let index = 0; index < css.length; index += 1) {
    if (css[index] === "{") depth += 1;
    if (css[index] === "}" && (depth -= 1) === 0) {
      rules.push(css.slice(start, index + 1));
      start = index + 1;
    }
  }

  return rules;
}

let off;
let on;
let onWithPlans;
let pwa;

before(() => {
  off = build("off", {});
  on = build("on", { VITE_MOBILE_ENABLED: "true" }, ["--mode", "preview"]);
  // Mobile on AND Smart Savings on, in a local preview build (the production workflow pins Smart Savings off).
  onWithPlans = build("on-plans", { VITE_MOBILE_ENABLED: "true", VITE_SMART_SAVINGS_ENABLED: "true" }, ["--mode", "preview"]);
  // Mobile on AND the PWA asked for, in a local preview build (a production-mode build needs the PWA approval: tests/mobilePwa.test.mjs).
  pwa = build("pwa", { VITE_MOBILE_ENABLED: "true", VITE_MOBILE_PWA: "true" }, ["--mode", "preview"]);
});

after(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
});

describe("a production build with Mobile off", () => {
  it("emits no Mobile chunk and no Mobile string in any JS, CSS or HTML file", () => {
    assert.deepEqual(files(off).filter((file) => /mobile/i.test(path.basename(file))), []);

    for (const file of assets(off)) {
      const content = text(file);
      for (const needle of MOBILE_STRINGS) assert.ok(!content.includes(needle), `${path.basename(file)} contains "${needle}"`);
    }
  });

  it("emits no Mobile custom property or selector in the stylesheet", () => {
    const css = stylesheets(off);
    assert.equal(css.length, 1, "still a single stylesheet");
    assert.doesNotMatch(text(css[0]), /--sm-|\.sm-|@keyframes sm-/);
  });

  it("emits no unreferenced chunk either: every JS file is reachable from index.html", () => {
    const html = text(path.join(off, "index.html"));
    const entry = html.match(/assets\/(index-[^"]+\.js)/)?.[1];
    assert.ok(entry, "entry chunk found in index.html");

    const all = new Map(files(off).filter((file) => file.endsWith(".js")).map((file) => [path.basename(file), text(file)]));
    const seen = new Set([entry]);
    const queue = [entry];

    while (queue.length) {
      const content = all.get(queue.pop()) ?? "";
      for (const match of content.matchAll(/["'`./]((?:[A-Za-z0-9_.-]+)-[A-Za-z0-9_-]{8}\.js)/g)) {
        if (all.has(match[1]) && !seen.has(match[1])) { seen.add(match[1]); queue.push(match[1]); }
      }
    }

    assert.deepEqual([...all.keys()].filter((name) => !seen.has(name)), []);
  });
});

describe("a production build with Mobile on (local testing mode)", () => {
  it("holds the Mobile screens in their own lazy chunk, and not in the entry bundle", () => {
    const chunks = files(on).filter((file) => /MobileApp-[^\\/]+\.js$/.test(file));
    assert.equal(chunks.length, 1);
    assert.ok(text(chunks[0]).includes(SENTINEL));

    for (const needle of [SENTINEL, "data-sm-build", "Mobile Foundation preview"]) assert.ok(!text(entryOf(on)).includes(needle), `entry contains "${needle}"`);
    assert.ok(statSync(entryOf(on)).size - statSync(entryOf(off)).size < 12_000, "the Mobile code in the entry (presentation gate and boot state) stays small");
  });

  // What Mobile Home needs: the entry chunk's static closure plus the Mobile chunk's (dynamic imports, the lazy screens, are not followed).
  function homeClosure(dir) {
    const all = new Map(files(dir).filter((file) => file.endsWith(".js")).map((file) => [path.basename(file), file]));
    const staticImports = (name) => [...text(all.get(name)).matchAll(/(?:from|import)\s*["']\.\/([^"']+\.js)["']/g)].map((match) => match[1]).filter((dep) => all.has(dep));
    const closure = (root) => {
      const seen = new Set([root]);
      const queue = [root];
      while (queue.length) for (const dep of staticImports(queue.pop())) if (!seen.has(dep)) { seen.add(dep); queue.push(dep); }
      return seen;
    };
    const entry = path.basename(entryOf(dir));
    const mobile = path.basename(files(dir).find((file) => /MobileApp-[^\/]+\.js$/.test(file)));
    return { names: new Set([...closure(entry), ...closure(mobile)]), entry: closure(entry), all };
  }

  it("keeps the screens out of what Home loads: only the shell, Home and the shared code are in the Mobile chunk's closure; the rest are on-demand chunks", () => {
    const { names, entry, all } = homeClosure(on);
    const mobileAdded = [...names].filter((name) => !entry.has(name)).reduce((sum, name) => sum + statSync(all.get(name)).size, 0);

    // Before the screens were lazy this was about 717 kB; a budget with a little room, so a screen imported statically again fails here.
    assert.ok(mobileAdded < 400_000, `Mobile adds ${mobileAdded} bytes of JavaScript to the entry's closure`);
    assert.ok(statSync(files(on).find((file) => /MobileApp-[^\/]+\.js$/.test(file))).size < 120_000, "the Mobile chunk itself holds only the shell, Home and the route table");

    // Code that only a screen has (class names its markup uses) is in an on-demand chunk and not in Home's closure.
    for (const needle of ["sm-cat-form", "sm-import-row", "sm-occurrence", "sm-debt-currency", "sm-payment-note"]) {
      assert.ok([...names].every((name) => !text(all.get(name)).includes(needle)), `Home's closure contains "${needle}"`);
      assert.ok([...all.keys()].some((name) => !names.has(name) && text(all.get(name)).includes(needle)), `no on-demand chunk holds "${needle}"`);
    }

    const screens = [...all.keys()].filter((name) => /^Mobile[A-Z][A-Za-z]+-/.test(name) && !/^Mobile(App|NotAvailable|Sheet)-/.test(name)); // the shell, and the tiny catch-all page, are eager on purpose
    assert.ok(screens.length >= 30, `${screens.length} on-demand screen chunks`);
    for (const name of screens) assert.ok(!names.has(name), `${name} is loaded with Home`);
  });

  it("loads the screens on demand from the Mobile chunk's own route table, and never from the entry or the HTML", () => {
    const route = text(files(on).find((file) => /MobileApp-[^\/]+\.js$/.test(file)));
    for (const screen of ["MobileActivity", "MobileAccounts", "MobileProfile", "MobileReports", "MobileWhatsApp"]) assert.match(route, new RegExp(`${screen}-[A-Za-z0-9_-]{8}\.js`), `${screen} is requested on demand`);
    assert.doesNotMatch(text(entryOf(on)), /MobileActivity-|MobileReports-/);
    assert.doesNotMatch(text(path.join(on, "index.html")), /MobileActivity|MobileReports/);
  });

  it("never references the Mobile chunk from the HTML, so a Desktop page does not request it", () => {
    assert.doesNotMatch(text(path.join(on, "index.html")), /MobileApp/);
    assert.match(text(entryOf(on)), /MobileApp-[A-Za-z0-9_-]{8}\.js/, "the entry loads it on demand");
  });

  it("adds only Mobile rules to the stylesheet; every Desktop rule is unchanged and in the same order", () => {
    // @import statements end with ";" not "}", so they would glue to the next rule: drop them first.
    const css = (dir) => text(stylesheets(dir)[0]).replace(/@import\s+"[^"]*"[^;{}]*;/g, "");
    const offRules = topLevelRules(css(off));
    const onRules = topLevelRules(css(on));
    // Mobile's own font faces (src/mobile/styles/fonts.css) are Mobile-owned families with the sm- prefix.
    const isMobile = (rule) => /\.sm-root|@keyframes sm-|^@font-face\{font-family:"?sm-/.test(rule);
    const added = onRules.filter(isMobile);
    const desktop = onRules.filter((rule) => !isMobile(rule));

    assert.ok(added.length > 20, `only ${added.length} Mobile rules found`);
    assert.deepEqual(desktop, offRules, "no Desktop rule added, removed, changed or moved");
  });

  it("still ships every Desktop chunk", () => {
    const names = (dir) => new Set(files(dir).map((file) => path.basename(file).replace(/-[A-Za-z0-9_-]{8}\.(js|css)$/, ".$1")));
    const offNames = names(off);
    const onNames = names(on);

    for (const name of offNames) assert.ok(onNames.has(name), `missing ${name}`);
  });
});

describe("test-only helpers in the Mobile bundle", () => {
  it("a Mobile build carries no test switch: the write gate reads only its frozen APPROVED list (the nine launch writes)", () => {
    const js = assets(on).filter((file) => file.endsWith(".js"));
    const all = js.map(text).join(" ");
    for (const needle of ["SMARTSPEND_TEST_ONLY", "setWriteApprovalsForTests", "setVoiceRecorderForTests", "resetPreferenceStoresForTests"]) assert.ok(!all.includes(needle), `found ${needle}`);

    const gateChunks = js.filter((file) => text(file).includes("Mobile does not send"));
    assert.equal(gateChunks.length, 1, "the write gate is in one chunk");
    const gate = text(gateChunks[0]);
    // `A=Object.freeze([...]),N=Object.freeze(["next-open"]),ok=op=>!N.includes(WRITES[op].serverDedup),
    // isWriteOpen=op=>Object.hasOwn(WRITES,op)&&ok(op)&&A.includes(op)`: no mutable override is consulted,
    // and the never-approvable guard ships in the build.
    assert.match(
      gate,
      /(\w+)=Object\.freeze\(\[[^\]]*\]\),(\w+)=Object\.freeze\(\[[`"']next-open[`"']\]\),(\w+)=\w+=>!\2\.includes\(\w+\[\w+\]\.serverDedup\),\w+=\w+=>Object\.hasOwn\(\w+,\w+\)&&\3\(\w+\)&&\1\.includes\(\w+\)/,
      "isWriteOpen reads the frozen APPROVED list and the never-approvable guard, and nothing else",
    );
    // The frozen list holds exactly the nine owner-approved writes.
    const list = gate.match(/(\w+)=Object\.freeze\(\[([^\]]*)\]\),\w+=Object\.freeze\(\[[`"']next-open/);
    assert.deepEqual([...list[2].matchAll(/[`"']([^`"']+)[`"']/g)].map((match) => match[1]), [...LAUNCH_WRITES]);
  });
});

describe("the Mobile PWA in the bundle", () => {
  it("a build with Mobile on but no PWA has no worker file, no manifest and no registration code; only the clean-up path", () => {
    assert.equal(files(on).some((file) => /[\\/]m[\\/](sw\.js|manifest\.webmanifest)$/.test(file)), false);
    const js = assets(on).filter((file) => file.endsWith(".js")).map(text).join(" ");
    for (const needle of ["m/sw.js", "smartspend-mobile-sw.js", "updateViaCache", "manifest.webmanifest", "apple-touch-icon", "apple-mobile-web-app"]) assert.ok(!js.includes(needle), `found ${needle}`);
    assert.ok(js.includes("sm-pwa-"), "the clean-up of an earlier worker's caches is there");
    assert.equal(files(on).some((file) => /smartspend-mobile-sw.js$|apple-touch-icon|icon-(192|512|maskable)/.test(file)), false, "no worker, icon or touch-icon file");
  });

  it("the flag-off build has nothing of the PWA at all", () => {
    const js = assets(off).map(text).join(" ");
    for (const needle of ["m/sw.js", "smartspend-mobile-sw.js", "sm-pwa-", "getRegistrations", "apple-touch-icon"]) assert.ok(!js.includes(needle), `found ${needle}`);
    assert.equal(files(off).some((file) => /smartspend-mobile-sw.js$|[\/]m[\/]/.test(file)), false, "no worker or Mobile file");
  });

  it("a local PWA build emits the worker at the root (scope /m), the manifest and every icon, and puts none of it in the HTML or the entry", () => {
    const rel = (file) => path.relative(pwa, file).split(path.sep).join("/");
    const emitted = files(pwa).map(rel);
    for (const file of ["smartspend-mobile-sw.js", "m/manifest.webmanifest", "m/icon-192.png", "m/icon-512.png", "m/icon-maskable-512.png", "m/apple-touch-icon.png"]) assert.ok(emitted.includes(file), `missing ${file}`);
    assert.ok(!emitted.includes("m/sw.js"), "no worker under /m/ (it could not control /m itself)");

    const manifest = JSON.parse(text(path.join(pwa, "m/manifest.webmanifest")));
    assert.equal(manifest.scope, "/m");
    for (const icon of manifest.icons) assert.ok(emitted.includes(icon.src.slice(1)), `manifest icon ${icon.src} is emitted`);

    // The metadata is added by the Mobile page at run time, so a Desktop page and the shared index.html carry none.
    const html = text(path.join(pwa, "index.html"));
    assert.doesNotMatch(html, /manifest|theme-color|apple-touch-icon|viewport-fit/);
    assert.ok(!text(entryOf(pwa)).includes("manifest.webmanifest"));
    // The registration code is in the Mobile part of the build, never in the entry.
    const holders = files(pwa).filter((file) => file.endsWith(".js") && text(file).includes("/smartspend-mobile-sw.js") && text(file).includes("viewport-fit=cover"));
    assert.equal(holders.length, 1, "one chunk holds the registration code");
    assert.notEqual(holders[0], entryOf(pwa));
  });
});

// What only the Smart Savings plan section has: its strings and its own chunk. (The section's request is a GET /savings-goals/{id}/plan.)
const PLAN_STRINGS = ["This goal has no Smart Savings plan", "Smart Savings plan", "planning.goals.plan.title", "smart-plan"];

describe("Smart Savings in the Mobile bundle", () => {
  it("with Smart Savings off (the production setting) there is no plan section, no plan string and no plan request in any Mobile file", () => {
    assert.deepEqual(files(on).filter((file) => /SmartPlanSection|smartPlanMessages/.test(path.basename(file))), []);

    const mobile = files(on).filter((file) => /MobileApp-[^\/]+\.js$/.test(file));
    assert.equal(mobile.length, 1);
    for (const needle of PLAN_STRINGS.slice(0, 3)) assert.ok(!text(mobile[0]).includes(needle), `the Mobile chunk contains "${needle}"`);
    // The facade file's plan read is a template with "/plan" at its end: it must not be in the chunk either.
    assert.doesNotMatch(text(mobile[0]), /\/plan[`"']/);
  });

  it("with Smart Savings on, the plan section is its own lazy chunk: not in the entry, not in the Mobile chunk", () => {
    const chunks = files(onWithPlans).filter((file) => /SmartPlanSection-[^\/]+\.js$/.test(file));
    assert.equal(chunks.length, 1);
    assert.ok(text(chunks[0]).includes("This goal has no Smart Savings plan"));

    const mobile = files(onWithPlans).filter((file) => /MobileApp-[^\/]+\.js$/.test(file));
    assert.equal(mobile.length, 1);
    assert.ok(!text(mobile[0]).includes("This goal has no Smart Savings plan"));
    assert.ok(!text(entryOf(onWithPlans)).includes("This goal has no Smart Savings plan"));
    // The goal's page is itself a lazy screen now (src/mobile/lazyScreens.js), so the on-demand request lives in its chunk.
    const goalPage = files(onWithPlans).filter((file) => /MobileGoalDetail-[^\/]+\.js$/.test(file));
    assert.equal(goalPage.length, 1);
    assert.match(text(goalPage[0]), /SmartPlanSection-[A-Za-z0-9_-]{8}\.js/, "the goal's page loads it on demand");
    assert.doesNotMatch(text(mobile[0]), /SmartPlanSection-[A-Za-z0-9_-]{8}\.js/, "and the Mobile chunk itself does not");
  });
});

describe("the real build command refuses unsafe flag values", () => {
  const run = (env, args = []) =>
    spawnSync(process.execPath, [VITE, "build", "--outDir", path.join(tmpdir(), "smartspend-never-written"), ...args], {
      cwd: ROOT,
      env: cleanEnv(env),
      encoding: "utf8",
    });

  it("production with the flag on and no approval fails before building", () => {
    const result = run({ VITE_MOBILE_ENABLED: "true" });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr + result.stdout, /SMARTSPEND_MOBILE_RELEASE_APPROVED/);
  });

  it("production with TRUE, 1 or yes fails instead of enabling Mobile", () => {
    for (const value of ["TRUE", "1", "yes"]) {
      const result = run({ VITE_MOBILE_ENABLED: value });
      assert.notEqual(result.status, 0, value);
      assert.match(result.stderr + result.stdout, /exactly "true" or "false"/, value);
    }
  });
});
