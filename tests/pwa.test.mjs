import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const web = path.join(root, "web");
const manifest = JSON.parse(readFileSync(path.join(web, "manifest.webmanifest"), "utf8"));

test("manifest is installable and uses relative paths", function () {
  assert.equal(manifest.start_url, "./");
  assert.equal(manifest.scope, "./");
  assert.equal(manifest.display, "standalone");
  const sizes = manifest.icons.map(function (i) { return i.sizes; });
  assert.ok(sizes.includes("192x192") && sizes.includes("512x512"));
  manifest.icons.forEach(function (i) {
    assert.ok(!i.src.startsWith("/"), "icon paths must be relative for GitHub Pages");
    assert.ok(existsSync(path.join(web, i.src)), i.src + " exists");
  });
});

test("service worker precaches files that exist", function () {
  const sw = readFileSync(path.join(web, "sw.js"), "utf8");
  const list = sw.match(/const SHELL = \[([\s\S]*?)\]/)[1].match(/"([^"]+)"/g).map(function (s) { return s.slice(1, -1); });
  assert.ok(list.length > 5);
  list.filter(function (p) { return p !== "./"; }).forEach(function (p) {
    assert.ok(existsSync(path.join(web, p)), p + " should exist");
  });
});

test("index.html uses only relative asset paths", function () {
  const html = readFileSync(path.join(web, "index.html"), "utf8");
  const refs = Array.from(html.matchAll(/(?:href|src)="([^"#]+)"/g)).map(function (m) { return m[1]; });
  refs.filter(function (r) { return !r.startsWith("http"); }).forEach(function (r) {
    assert.ok(!r.startsWith("/"), r + " should be relative");
  });
});

test("credit line only appears in the app manifests", function () {
  const credit = ["Made", "by", "Farbod", "Yekta"].join(" ");
  const allowed = new Set(["web/manifest.webmanifest", "mobile/app.json", "web/js/pro-gate.js"]);
  const hits = [];
  (function walk(dir) {
    readdirSync(dir).forEach(function (name) {
      if (name === "node_modules" || name === ".git" || name === "screenshots") return;
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) return walk(full);
      if (/\.(png|jpg|zip)$/.test(name)) return;
      if (readFileSync(full, "utf8").includes(credit)) hits.push(path.relative(root, full).split(path.sep).join("/"));
    });
  })(root);
  assert.ok(hits.includes("web/manifest.webmanifest"));
  hits.forEach(function (h) { assert.ok(allowed.has(h), "unexpected credit in " + h); });
});
