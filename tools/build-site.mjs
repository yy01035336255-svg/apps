#!/usr/bin/env node
// بيبني مجلد _site اللي بيتنشر على GitHub Pages.
// بيقرا SB_URL و SB_KEY من متغيرات البيئة (سيكرتس المستودع) — عشان المفاتيح متبقاش في الكود.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE = path.join(ROOT, "_site");
const APPS = path.join(ROOT, "apps");

const SB_URL = (process.env.SB_URL || "").trim();
const SB_KEY = (process.env.SB_KEY || "").trim();

if (!SB_URL || !SB_KEY) {
  console.error("SB_URL أو SB_KEY مش موجودين. لازم يكونوا سيكرتس في المستودع (Settings ثم Secrets and variables ثم Actions).");
  process.exit(1);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dst = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(src, dst);
    else fs.copyFileSync(src, dst);
  }
}

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { return null; }
}

fs.rmSync(SITE, { recursive: true, force: true });
fs.mkdirSync(SITE, { recursive: true });

const slugs = fs.existsSync(APPS)
  ? fs.readdirSync(APPS, { withFileTypes: true }).filter(function (d) { return d.isDirectory(); }).map(function (d) { return d.name; }).sort()
  : [];

const apps = slugs.map(function (slug) {
  const conf = readJson(path.join(APPS, slug, "app.config.json")) || {};
  return { slug: slug, name: conf.name || slug, created: conf.created || "" };
});

const rows = apps.length
  ? apps.map(function (a) {
      return '      <li class="app"><a href="apps/' + a.slug + '/"><span class="name">' + escapeHtml(a.name) + '</span><span class="meta">apps/' + a.slug + '/</span></a></li>';
    }).join("\n")
  : '      <li class="empty">مفيش تطبيقات بعد. شغّل المولّد وارفع.</li>';

const home = fs.readFileSync(path.join(ROOT, "site", "home.html"), "utf8").replace("<!--APPS-->", rows);
fs.writeFileSync(path.join(SITE, "index.html"), home, "utf8");
fs.writeFileSync(path.join(SITE, ".nojekyll"), "", "utf8");

/* القالب: بيتنسخ زي ما هو عشان الفهرس يوصله */
const TPL = path.join(ROOT, "template");
if (fs.existsSync(TPL)) copyDir(TPL, path.join(SITE, "template"));

/* نسخة احتياطية من متجر التطبيقات الكبير — بتتنشر في جذر الموقع */
const STORE = path.join(ROOT, "site", "store.html");
if (fs.existsSync(STORE)) fs.copyFileSync(STORE, path.join(SITE, "store.html"));

for (const app of apps) {
  const from = path.join(APPS, app.slug);
  const to = path.join(SITE, "apps", app.slug);
  copyDir(from, to);
  fs.rmSync(path.join(to, "app.config.json"), { force: true });
  const config = { url: SB_URL, key: SB_KEY, app: app.slug, name: app.name };
  fs.writeFileSync(path.join(to, "config.js"), "window.__APP_CONFIG__ = " + JSON.stringify(config) + ";\n", "utf8");
}

console.log("✅ اتبنى _site — " + apps.length + " تطبيق");
apps.forEach(function (a) { console.log("   apps/" + a.slug + "/ — " + a.name); });
