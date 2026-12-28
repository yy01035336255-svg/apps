#!/usr/bin/env node
// مولّد التطبيقات: بياخد اسم التطبيق وينشئ نسخة كاملة من القالب جوه apps/<slug>/
//
// الاستخدام:
//   node tools/new-app.mjs --name "قائمة مشترياتي" --slug shopping
//   node tools/new-app.mjs --name "حاسبة الديون"

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TEMPLATE = path.join(ROOT, "template");
const APPS = path.join(ROOT, "apps");

const AR = {
  "ا": "a", "أ": "a", "إ": "e", "آ": "a", "ب": "b", "ت": "t", "ث": "th", "ج": "j",
  "ح": "h", "خ": "kh", "د": "d", "ذ": "dh", "ر": "r", "ز": "z", "س": "s", "ش": "sh",
  "ص": "s", "ض": "d", "ط": "t", "ظ": "z", "ع": "a", "غ": "gh", "ف": "f", "ق": "q",
  "ك": "k", "ل": "l", "م": "m", "ن": "n", "ه": "h", "و": "w", "ي": "y", "ى": "a",
  "ة": "a", "ء": "", "ئ": "e", "ؤ": "o", "َ": "", "ُ": "", "ِ": "", "ْ": "", "ّ": "", "ً": "", "ٌ": "", "ٍ": ""
};

function slugify(value) {
  const text = String(value || "").trim().toLowerCase();
  let out = "";
  for (const ch of text) {
    if (AR[ch] !== undefined) out += AR[ch];
    else if (/[a-z0-9]/.test(ch)) out += ch;
    else out += "-";
  }
  out = out.replace(/-+/g, "-").replace(/^-+|-+$/g, "");
  if (!out || out.length < 2) out = "app-" + Math.random().toString(36).slice(2, 7);
  return out.slice(0, 40).replace(/-+$/g, "");
}

function parseArgs(argv) {
  const args = { name: "", slug: "", linkBase: "", force: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--name") args.name = argv[++i] || "";
    else if (a === "--slug") args.slug = argv[++i] || "";
    else if (a === "--link-base") args.linkBase = argv[++i] || "";
    else if (a === "--force") args.force = true;
    else if (a === "--help" || a === "-h") args.help = true;
  }
  return args;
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

function linkBase(explicit) {
  if (explicit) return explicit.replace(/\/+$/, "");
  const repo = process.env.GITHUB_REPOSITORY || "";
  if (repo.includes("/")) {
    const parts = repo.split("/");
    return "https://" + parts[0] + ".github.io/" + parts[1];
  }
  return "";
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.name) {
    console.log('الاستخدام: node tools/new-app.mjs --name "اسم التطبيق" [--slug english-name] [--force]');
    process.exit(args.help ? 0 : 1);
  }
  if (!fs.existsSync(path.join(TEMPLATE, "index.html"))) {
    console.error("مفيش مجلد template — شغّل الأمر من جوه المستودع.");
    process.exit(1);
  }

  const name = args.name.trim();
  const slug = slugify(args.slug || args.name);
  const target = path.join(APPS, slug);

  if (fs.existsSync(target) && !args.force) {
    console.error("المجلد apps/" + slug + " موجود بالفعل. اختار اسم تاني أو استخدم --force.");
    process.exit(1);
  }

  copyDir(TEMPLATE, target);

  const config = {
    name: name,
    slug: slug,
    table: "app_items",
    created: new Date().toISOString().slice(0, 10)
  };
  fs.writeFileSync(path.join(target, "app.config.json"), JSON.stringify(config, null, 2) + "\n", "utf8");

  const base = linkBase(args.linkBase);
  fs.writeFileSync(
    path.join(target, "README.md"),
    "# " + name + "\n\nتطبيق متولّد من القالب — تسجيل دخول + جدول واحد + نشر تلقائي.\n\n- اللينك: " +
      (base ? base + "/apps/" + slug + "/" : "بيظهر بعد النشر") +
      "\n- الجدول: `app_items` (صفوف التطبيق ده بس، وكل مستخدم بيشوف صفوفه هو).\n",
    "utf8"
  );

  console.log("✅ اتولّد التطبيق: " + name);
  console.log("   المجلد: apps/" + slug);
  if (base) console.log("   اللينك بعد النشر: " + base + "/apps/" + slug + "/");
}

main();
