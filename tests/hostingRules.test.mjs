import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

/*
 * public/.htaccess is copied into every build and is the only host configuration the
 * repository ships. These checks pin what the Mobile PWA needs from the host
 * (docs/mobile/RELEASE-AND-ROLLBACK.md): no-cache on index.html and the workers, the
 * manifest and JavaScript MIME types, and an SPA fallback that also covers /m/.
 */
const rules = readFileSync(new URL("../public/.htaccess", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const active = rules.split("\n").filter((line) => !line.trim().startsWith("#")).join("\n");

const noCacheBlock = active.match(/<FilesMatch "([^"]+)">\s*Header set Cache-Control "no-cache"\s*<\/FilesMatch>/);

test("index.html, the Mobile worker, the retire worker and the manifest are no-cache", () => {
  assert.ok(noCacheBlock, "a FilesMatch block setting Cache-Control: no-cache");
  const pattern = new RegExp(noCacheBlock[1]);
  for (const name of ["index.html", "smartspend-mobile-sw.js", "sw.js", "manifest.webmanifest"]) assert.ok(pattern.test(name), `${name} not covered`);
  for (const name of ["index-CKqGBkPX.js", "app.css", "icon-192.png", "xindex.html"]) assert.ok(!pattern.test(name), `${name} wrongly covered`);
});

test("nothing marks JavaScript immutable, so a worker can never be pinned", () => {
  assert.ok(!/immutable/.test(active));
  assert.equal((active.match(/Header set Cache-Control/g) ?? []).length, 1);
});

test("MIME types: JavaScript and the web app manifest", () => {
  assert.match(active, /AddType text\/javascript \.js\b/);
  assert.match(active, /AddType application\/manifest\+json \.webmanifest\b/);
});

test("directory listings and content negotiation are off; security headers are set", () => {
  assert.match(active, /^Options -Indexes -MultiViews$/m);
  assert.match(active, /Header set X-Content-Type-Options "nosniff"/);
  assert.match(active, /Header set Referrer-Policy "strict-origin-when-cross-origin"/);
});

test("SPA fallback serves index.html for every non-file path, directories included (/m/)", () => {
  assert.match(active, /RewriteCond %\{REQUEST_FILENAME\} !-f/);
  assert.doesNotMatch(active, /!-d/);
  assert.match(active, /RewriteRule \^ \/index\.html \[L\]/);
});
